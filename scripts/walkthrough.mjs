const task = await taskSpace("saas-lab-walkthrough");
const page = task.page("p1");

console.log("[EgoBrowser] Navigating to http://localhost:3000 ...");
await page.goto("http://localhost:3000");
await new Promise(r => setTimeout(r, 2500));

async function waitForText(text, maxSeconds = 30) {
  for (let i = 0; i < maxSeconds * 2; i++) {
    const found = await page.evaluate((t) => document.body.innerText.includes(t), text);
    if (found) return true;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error("Timeout waiting for: " + text);
}

// 1. Initial Overview Screenshot
await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/01-executive-overview.png", 
  fullPage: false 
});
console.log("Captured: 01-executive-overview.png");

// 2. Scenario 1: Worker Crash Demo
console.log("[EgoBrowser] Running Scenario 1: Worker Crash...");
await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("button"));
  const btn = btns.find(b => b.textContent && b.textContent.includes("Run Worker Crash Demo"));
  if (btn) btn.click();
});

await waitForText("Worker Crash & Pending Backlog Recovery", 35);
await new Promise(r => setTimeout(r, 1500));

await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/02-worker-crash-backlog.png", 
  fullPage: false 
});
console.log("Captured: 02-worker-crash-backlog.png");

// 3. Scenario 2: Duplicate Delivery Demo
console.log("[EgoBrowser] Running Scenario 2: Duplicate Delivery...");
await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("button"));
  const btn = btns.find(b => b.textContent && b.textContent.includes("Run Duplicate Delivery Demo"));
  if (btn) btn.click();
});

await waitForText("Duplicate Message Delivery & Idempotency Guarantee", 35);
await new Promise(r => setTimeout(r, 1500));

await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/03-duplicate-delivery-suppressed.png", 
  fullPage: false 
});
console.log("Captured: 03-duplicate-delivery-suppressed.png");

// 4. Scenario 3: Disaster Recovery Demo
console.log("[EgoBrowser] Running Scenario 3: Disaster Recovery...");
await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("button"));
  const btn = btns.find(b => b.textContent && b.textContent.includes("Run Disaster Recovery Demo"));
  if (btn) btn.click();
});

await waitForText("Disaster Recovery, Backup Restore & Outbox Replay", 40);
await new Promise(r => setTimeout(r, 1500));

await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/04-disaster-recovery-reconciliation.png", 
  fullPage: false 
});
console.log("Captured: 04-disaster-recovery-reconciliation.png");

// 5. Tampering Injection & Reconciliation Detection
console.log("[EgoBrowser] Testing Deliberate Discrepancy & Reconciliation...");
await page.evaluate(() => {
  window.confirm = () => true;
  const btns = Array.from(document.querySelectorAll("button"));
  const btn = btns.find(b => b.textContent && b.textContent.includes("Inject Rp150K"));
  if (btn) btn.click();
});

await new Promise(r => setTimeout(r, 1500));

await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("button"));
  const btn = btns.find(b => b.textContent && b.textContent.includes("Run Reconciliation"));
  if (btn) btn.click();
});

await new Promise(r => setTimeout(r, 2500));

// Scroll down to show Reconciliation section clearly
await page.evaluate(() => {
  window.scrollTo(0, 750);
});
await new Promise(r => setTimeout(r, 1000));

await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/05-reconciliation-tampering-detected.png", 
  fullPage: false 
});
console.log("Captured: 05-reconciliation-tampering-detected.png");

// 6. Full Dashboard Screenshot
await page.screenshot({ 
  path: "/Users/arifrahman/saas-business-continuity-lab/docs/assets/06-full-dashboard.png", 
  fullPage: true 
});
console.log("Captured: 06-full-dashboard.png");

await task.finish({ keep: [] });
console.log("All walkthrough scenarios and screenshots successfully completed!");
