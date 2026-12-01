/**
 * ============================================================================
 * Montreal Student Coin (MSC) — Minimal Vanilla JS Frontend
 * ============================================================================
 * Connects directly to MetaMask via ethers.js v6 (loaded from CDN in index.html).
 * Zero React, zero build step required to run the demo.
 */
// https://sepolia.etherscan.io/tx/0xe7b21cc65676a0cc11736e1dc4e77d9889577e56a7d3dc35efd675e0fbec252c
//https://sepolia.etherscan.io/tx/0x21db33cc9030de1e9427ef39411bf0517a33789dc391620c3aee10f53e1686af
// ----------------------------------------------------------------------------
// 1. CONFIGURATION — Paste your deployed MontrealStudentCoin address here
// ----------------------------------------------------------------------------
const MSC_ADDRESS = "0xcfd3166f7905c29076c540eeec3a51f28bb7d281";

// Approved Montreal university email domains checked during .eml parsing
const ALLOWED_DOMAINS = [
  "concordia.ca",
  "live.concordia.ca",
  "mcgill.ca",
  "mail.mcgill.ca",
  "umontreal.ca",
  "uqam.ca",
  "courrier.uqam.ca"
];

// Human-Readable ABI: lists ONLY the Solidity functions our UI actually calls.
// Ethers.js automatically compiles these signatures into ABI calls.
const MSC_ABI = [
  "function currentSemester() view returns (uint256)",
  "function totalDonatedCents() view returns (uint256)",
  "function availablePoolCents() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function getDonationCount() view returns (uint256)",
  "function donations(uint256) view returns (string donorName, string paymentMethod, uint256 amountCents, uint256 timestamp)",
  "function recordDonation(string donorName, string paymentMethod, uint256 amountCents) external",
  "function claimStipend(bytes proof, bytes32 nullifier) external",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function redeem(uint256 amountCents) external",
  "function setMerchant(address merchant, bool approved) external",
  "function simulateGraduation(address student) external",
  "function reclaimExpired(address student) external"
];

// ----------------------------------------------------------------------------
// 2. APPLICATION STATE & HELPERS
// ----------------------------------------------------------------------------
let provider;           // Read-only Ethereum connection (via MetaMask)
let signer;             // Active MetaMask account that signs transactions
let mscContract;        // Connected MontrealStudentCoin contract instance
let preparedProof = null;      // Bytes payload sent to claimStipend()
let preparedNullifier = null;  // Private bytes32 hash sent to claimStipend()

// Tiny DOM shorthand helpers
const $ = (id) => document.getElementById(id);
const log = (msg) => { $("statusLog").textContent = msg; };

// Convert on-chain integer cents (e.g., 1550n) -> formatted CAD string ("$15.50")
const fmtCAD = (cents) => `$${(Number(cents) / 100).toFixed(2)}`;

// Convert user input dollars (e.g., "15.50") -> integer cents (1550)
const toCents = (dollars) => Math.round(Number(dollars) * 100);

// Prevent basic HTML injection when rendering donor names from the blockchain
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

// ----------------------------------------------------------------------------
// 3. TAB SWITCHING LOGIC
// ----------------------------------------------------------------------------
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .panel").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
  });
});

// ----------------------------------------------------------------------------
// 4. WALLET CONNECTION & ON-CHAIN STATE REFRESH
// ----------------------------------------------------------------------------

/**
 * Fetches live balances and the transparent donation ledger directly from Ethereum.
 */
async function refreshAll() {
  if (!signer || !mscContract) return;

  const addr = await signer.getAddress();

  // Batch read-only RPC calls in parallel for snappy UI updates
  const [donated, pool, msc, count] = await Promise.all([
    mscContract.totalDonatedCents(),
    mscContract.availablePoolCents(),
    mscContract.balanceOf(addr),
    mscContract.getDonationCount()
  ]);

  $("walletAddr").textContent = `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  $("totalDonated").textContent = fmtCAD(donated);
  $("poolBal").textContent = fmtCAD(pool);
  $("mscBal").textContent = `${fmtCAD(msc)} MSC`;

  // Populate the Transparent Donation Ledger table (newest first)
  const tbody = $("ledgerBody");
  const totalCount = Number(count);
  if (totalCount === 0) {
    tbody.innerHTML = `<tr><td colspan="5">No donations recorded on-chain yet.</td></tr>`;
    return;
  }

  const rows = [];
  for (let i = totalCount - 1; i >= 0; i--) {
    const d = await mscContract.donations(i);
    const time = new Date(Number(d.timestamp) * 1000).toLocaleTimeString();
    rows.push(
      `<tr>
        <td>#${i + 1}</td>
        <td>${escapeHtml(d.donorName)}</td>
        <td>${escapeHtml(d.paymentMethod)}</td>
        <td>${fmtCAD(d.amountCents)}</td>
        <td>${time}</td>
      </tr>`
    );
  }
  tbody.innerHTML = rows.join("");
}

/**
 * Connects MetaMask and instantiates the MSC smart contract object.
 */
async function connectWallet() {
  if (!window.ethereum) {
    return log("MetaMask not found. Please install the MetaMask browser extension.");
  }
  if (MSC_ADDRESS === "0xYOUR_DEPLOYED_MSC_CONTRACT_ADDRESS") {
    return log("Please paste your deployed MSC contract address into app.js first.");
  }

  try {
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []); // Triggers MetaMask popup
    signer = await provider.getSigner();
    mscContract = new ethers.Contract(MSC_ADDRESS, MSC_ABI, signer);

    await refreshAll();
    log("MetaMask connected! Transparent CAD ledger loaded from Ethereum.");
  } catch (e) {
    log(`Connection error: ${e.shortMessage || e.message}`);
  }
}

$("connectBtn").addEventListener("click", connectWallet);

// Automatically update UI whenever you switch MetaMask accounts during the live demo
window.ethereum?.on("accountsChanged", connectWallet);

// ----------------------------------------------------------------------------
// 5. TAB 1 — ALUMNI SIMULATED CARD / INTERAC DONATION -> ON-CHAIN LEDGER
// ----------------------------------------------------------------------------
$("donateBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const donor = $("donorName").value.trim() || "Anonymous";
    const method = $("payMethod").value;
    const cents = toCents($("donateAmt").value);

    // Step 1: Simulate payment processor (Stripe / Interac) approval delay
    log(`Processing simulated ${method} payment of ${fmtCAD(cents)} CAD...`);
    await new Promise((resolve) => setTimeout(resolve, 800));

    // Step 2: Write the CAD deposit permanently to the Ethereum transparent ledger
    log("Payment approved! Recording CAD deposit on Ethereum...");
    const tx = await mscContract.recordDonation(donor, method, cents);
    await tx.wait(); // Wait for 1 block confirmation

    await refreshAll();
    log(`Confirmed! ${fmtCAD(cents)} CAD donation is now auditable on-chain (tx: ${tx.hash.slice(0, 10)}...).`);
  } catch (e) {
    log(`Error: ${e.shortMessage || e.message}`);
  }
});

// ----------------------------------------------------------------------------
// 6. TAB 2 — STUDENT PRIVATE ZK EMAIL PARSING, CLAIM & CAMPUS SPENDING
// ----------------------------------------------------------------------------

/**
 * Parses an uploaded .eml file LOCALLY in the browser.
 * PRIVACY GUARANTEE: The student's name and email address never leave this browser tab.
 * Only `preparedNullifier` (a one-way cryptographic hash) and `preparedProof` go on-chain.
 */
async function parseEmlFile() {
  const file = $("emlFile").files[0];
  if (!file) return;

  const emlText = await file.text();

  // Check if the email contains a standard DKIM cryptographic signature header
  const hasDkim = /^DKIM-Signature:/im.test(emlText);

  // Extract the sender email address from the "From:" header
  const fromMatch = emlText.match(/^From:.*?([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/im);
  if (!fromMatch) {
    $("emlPreview").textContent = "Could not find a valid From: email address in this .eml file.";
    $("claimBtn").disabled = true;
    return;
  }

  const email = fromMatch[1].toLowerCase();
  const domain = email.split("@")[1];
  const domainOk = $("allowAnyDomain").checked || ALLOWED_DOMAINS.includes(domain);

  if (!domainOk) {
    $("emlPreview").textContent = `Domain "@${domain}" is not an approved Montreal university domain.`;
    $("claimBtn").disabled = true;
    return;
  }

  // Read current semester from the contract (fallback to 202601 if not connected yet)
  const semester = mscContract ? (await mscContract.currentSemester()).toString() : "202601";

  // Compute deterministic private nullifier = keccak256(email + "::" + semester).
  // Same email + same semester ALWAYS yields the same hash -> prevents double claims!
  preparedNullifier = ethers.keccak256(ethers.toUtf8Bytes(`${email}::${semester}`));

  // DEMO MODE PROOF:
  // When upgrading to the live ZK Email Registry (Vite + @zk-email/sdk), replace the line
  // below with: `const proofObj = await blueprint.generateProof(emlText);`
  // and ABI-encode `proofObj` into `preparedProof`.
  preparedProof = ethers.toUtf8Bytes(`dkim:${hasDkim}:${domain}`);

  $("emlPreview").textContent =
    `Verified Locally (Email Never Sent On-Chain)\n` +
    `University Domain : @${domain}\n` +
    `DKIM-Signature    : ${hasDkim ? "Present" : "Missing (allowed in demo mode)"}\n` +
    `Semester          : ${semester}\n` +
    `Private Nullifier : ${preparedNullifier}`;

  $("claimBtn").disabled = false;
}

$("emlFile").addEventListener("change", parseEmlFile);
$("allowAnyDomain").addEventListener("change", parseEmlFile);

// Submit the private nullifier + proof on-chain to mint the $100.00 MSC stipend
$("claimBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    log("Submitting ZK proof and private nullifier on-chain...");
    const tx = await mscContract.claimStipend(preparedProof, preparedNullifier);
    await tx.wait();
    await refreshAll();
    log("$100.00 MSC stipend claimed! Inspect the tx on Etherscan to confirm zero PII is on-chain.");
  } catch (e) {
    log(`Reverted by smart contract: ${e.shortMessage || e.message}`);
  }
});

// Spend MSC at an approved campus vendor (reverts if recipient is not allowlisted!)
$("payBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const to = $("payTo").value.trim();
    const cents = toCents($("payAmt").value);
    log(`Sending ${fmtCAD(cents)} MSC payment...`);
    const tx = await mscContract.transfer(to, cents);
    await tx.wait();
    await refreshAll();
    log(`Campus payment of ${fmtCAD(cents)} MSC confirmed!`);
  } catch (e) {
    // Expected error when testing P2P transfers or expired student wallets
    log(`Blocked by smart contract: ${e.shortMessage || e.message}`);
  }
});

// ----------------------------------------------------------------------------
// 7. TAB 3 — MERCHANT CAD PAYOUT REDEMPTION
// ----------------------------------------------------------------------------
$("redeemBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const cents = toCents($("redeemAmt").value);
    log(`Burning ${fmtCAD(cents)} MSC and authorizing CAD bank payout...`);
    const tx = await mscContract.redeem(cents);
    const receipt = await tx.wait();
    await refreshAll();
    log(`Payout logged! ${fmtCAD(cents)} CAD queued to merchant bank account (tx: ${receipt.hash.slice(0, 10)}...).`);
  } catch (e) {
    log(`Error: ${e.shortMessage || e.message}`);
  }
});

// ----------------------------------------------------------------------------
// 8. TAB 4 — UNIVERSITY ADMIN CONTROLS
// ----------------------------------------------------------------------------
$("approveMerchantBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const addr = $("merchantAddr").value.trim();
    log("Approving campus vendor on-chain...");
    await (await mscContract.setMerchant(addr, true)).wait();
    log(`Campus vendor ${addr} is now approved to accept MSC and redeem CAD!`);
  } catch (e) {
    log(`Error: ${e.shortMessage || e.message}`);
  }
});

$("gradBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const addr = $("gradStudentAddr").value.trim();
    log("Simulating student graduation (setting expiry to past timestamp)...");
    await (await mscContract.simulateGraduation(addr)).wait();
    log("Student marked graduated. Any attempt to spend their MSC will now revert.");
  } catch (e) {
    log(`Error: ${e.shortMessage || e.message}`);
  }
});

$("reclaimBtn").addEventListener("click", async () => {
  if (!mscContract) return log("Connect MetaMask first.");

  try {
    const addr = $("gradStudentAddr").value.trim();
    log("Burning expired MSC and recycling funds back into Alumni Pool...");
    await (await mscContract.reclaimExpired(addr)).wait();
    await refreshAll();
    log("Success! Leftover MSC burned and CAD backing returned to Available Pool.");
  } catch (e) {
    log(`Error: ${e.shortMessage || e.message}`);
  }
});
