package infrastructure

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	ExchangeTransactions = "transactions.exchange"
	QueueTransactions    = "transactions.process"
	QueueDLQ             = "transactions.dlq"
	RoutingKeyProcess    = "transaction.created"
	RoutingKeyDLQ        = "transaction.dlq"
)

type RabbitMQ struct {
	Conn    *amqp.Connection
	Channel *amqp.Channel
	mu      sync.Mutex
	url     string
}

func NewRabbitMQ(url string) (*RabbitMQ, error) {
	conn, err := amqp.DialConfig(url, amqp.Config{
		Heartbeat: 10 * time.Second,
	})
	if err != nil {
		return nil, fmt.Errorf("failed connecting to RabbitMQ: %w", err)
	}

	ch, err := conn.Channel()
	if err != nil {
		conn.Close()
		return nil, fmt.Errorf("failed opening RabbitMQ channel: %w", err)
	}

	rmq := &RabbitMQ{
		Conn:    conn,
		Channel: ch,
		url:     url,
	}

	if err := rmq.setupTopology(); err != nil {
		rmq.Close()
		return nil, fmt.Errorf("failed setting up RabbitMQ topology: %w", err)
	}

	slog.Info("RabbitMQ connected and topology configured successfully")
	return rmq, nil
}

func (r *RabbitMQ) setupTopology() error {
	// Declare DLX and DLQ
	if err := r.Channel.ExchangeDeclare(
		"transactions.dlx",
		"direct",
		true,
		false,
		false,
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed declaring DLX: %w", err)
	}

	if _, err := r.Channel.QueueDeclare(
		QueueDLQ,
		true,
		false,
		false,
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed declaring DLQ: %w", err)
	}

	if err := r.Channel.QueueBind(
		QueueDLQ,
		RoutingKeyDLQ,
		"transactions.dlx",
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed binding DLQ: %w", err)
	}

	// Main Exchange
	if err := r.Channel.ExchangeDeclare(
		ExchangeTransactions,
		"direct",
		true,
		false,
		false,
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed declaring transactions exchange: %w", err)
	}

	// Main Queue with Dead Letter routing
	args := amqp.Table{
		"x-dead-letter-exchange":    "transactions.dlx",
		"x-dead-letter-routing-key": RoutingKeyDLQ,
	}

	if _, err := r.Channel.QueueDeclare(
		QueueTransactions,
		true,
		false,
		false,
		false,
		args,
	); err != nil {
		return fmt.Errorf("failed declaring main transactions queue: %w", err)
	}

	if err := r.Channel.QueueBind(
		QueueTransactions,
		RoutingKeyProcess,
		ExchangeTransactions,
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed binding main queue: %w", err)
	}

	return nil
}

func (r *RabbitMQ) Publish(ctx context.Context, exchange, routingKey string, body []byte, msgID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	return r.Channel.PublishWithContext(ctx,
		exchange,
		routingKey,
		false, // mandatory
		false, // immediate
		amqp.Publishing{
			DeliveryMode: amqp.Persistent,
			ContentType:  "application/json",
			MessageId:    msgID,
			Timestamp:    time.Now().UTC(),
			Body:         body,
		},
	)
}

func (r *RabbitMQ) Close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.Channel != nil {
		r.Channel.Close()
	}
	if r.Conn != nil {
		r.Conn.Close()
	}
}
