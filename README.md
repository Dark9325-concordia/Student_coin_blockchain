# Montreal Student Coin (MSC)

An alumni-funded, privacy-preserving, closed-loop campus currency built on the Ethereum Sepolia Testnet using Solidity (`^0.8.24`) and a zero-build vanilla JavaScript frontend.

---

## Table of Contents
1. [Project Structure](#1-project-structure)
2. [Prerequisites](#2-prerequisites)
3. [MetaMask & Testnet Configuration](#3-metamask--testnet-configuration)
4. [Smart Contract Configuration & Deployment](#4-smart-contract-configuration--deployment)
5. [Frontend Configuration](#5-frontend-configuration)
6. [Running the Application Locally](#6-running-the-application-locally)
7. [Preparing a Test `.eml` File](#7-preparing-a-test-eml-file)
8. [End-to-End Execution Walkthrough](#8-end-to-end-execution-walkthrough)
9. [Troubleshooting](#9-troubleshooting)

---

## 1. Project Structure

```text
├── contracts/
│   └── SimpleMontrealStudentCoin.sol   # Solidity ^0.8.24 smart contract
├── frontend/
│   ├── index.html                      # Single-page UI (loads ethers.js v6 via CDN)
│   ├── style.css                       # Native CSS Grid/Flexbox styling
│   └── app.js                          # MetaMask integration, local .eml parser & contract calls
└── README.md
```

---

## 2. Prerequisites

Before running the project, ensure you have the following installed:

- **Web Browser:** Chrome, Brave, Edge, or Firefox.
- **MetaMask Extension:** Installed from [metamask.io](https://metamask.io/).
- **Python 3:** Required to serve the frontend over `http://localhost` (MetaMask's `window.ethereum` provider does not inject into `file://` URLs).
  - Verify installation:
    ```bash
    python3 --version
    # or on Windows:
    python --version
    ```
- **Git:** To clone the repository.
- **Internet Connection:** Required for Sepolia RPC calls and loading `ethers.js v6.13.4` from jsDelivr CDN.

---

## 3. MetaMask & Testnet Configuration

### 3.1 Enable the Sepolia Testnet
1. Open **MetaMask** and click the **Network selector** in the top-left corner.
2. Toggle **Show test networks** to **ON**.
3. Select **Sepolia** from the network list.

### 3.2 Create Three Test Accounts
To test all four user roles, create three separate accounts inside MetaMask:

| Account | Suggested Name | Role | Purpose |
| :--- | :--- | :--- | :--- |
| **Account 1** | `Alumni / Admin` | University Admin & Alumni Donor | Deploys the contract, records CAD donations, approves merchants, triggers graduation/reclaim |
| **Account 2** | `Student` | University Student | Uploads `.eml` file, claims `$100.00 MSC`, pays approved campus vendors |
| **Account 3** | `Merchant` | Campus Merchant | Receives closed-loop MSC payments and redeems them for 1:1 CAD payouts |

### 3.3 Fund Accounts with Sepolia Test ETH
Every on-chain transaction requires gas fees in SepoliaETH:
1. Visit a public Sepolia faucet (e.g., the **Sepolia PoW Faucet**).
2. Paste **Account 1's** wallet address, mine/claim free SepoliaETH (e.g., `0.05`–`0.15 SepETH`).
3. Inside MetaMask, send a small amount (e.g., `0.01 SepETH`) from **Account 1** to **Account 2** and **Account 3** so all three accounts can pay for gas.

---

## 4. Smart Contract Configuration & Deployment

> **Quick Start Note:** `frontend/app.js` is already pre-configured with a live Sepolia deployment (`0xcfd3166f7905c29076c540eeec3a51f28bb7d281`). If you want to use your own fresh contract instance (so your Account 1 is the `admin`), follow the steps below.

### 4.1 Clone the Repository
```bash
git clone <your-repository-url>
cd <your-repository-folder>
```

### 4.2 Review / Customize Contract Parameters *(Optional)*
Open `contracts/SimpleMontrealStudentCoin.sol` and adjust any default economic parameters before compiling:

```solidity
uint256 public currentSemester = 202601; // Active academic term (e.g., Winter 2026)
uint256 public stipendAmount = 10000;    // Stored in integer cents (10000 = $100.00 CAD)
uint256 public expiryDays = 120 days;    // Token validity window
```

### 4.3 Compile & Deploy via Remix IDE
1. Open [Remix IDE](https://remix.ethereum.org/) in your browser.
2. Create a new file named `SimpleMontrealStudentCoin.sol` and paste the contents of `contracts/SimpleMontrealStudentCoin.sol`.
3. Open the **Solidity Compiler** tab (left sidebar):
   - Set **Compiler** to **`0.8.24`** (or any `0.8.24+` version).
   - Click **Compile SimpleMontrealStudentCoin.sol**.
4. Open the **Deploy & Run Transactions** tab:
   - Set **Environment** to **Injected Provider - MetaMask**.
   - Confirm MetaMask is connected to **Sepolia** and **Account 1 (Admin)** is selected.
   - Click **Deploy** and confirm the transaction in MetaMask.
5. Once confirmed, copy the newly deployed **Contract Address** from the **Deployed Contracts** panel.

---

## 5. Frontend Configuration

Open `frontend/app.js` and configure the following constants at the top of the file:

### 5.1 Set Your Deployed Contract Address
Replace `MSC_ADDRESS` with the address you copied from Remix:

```javascript
const MSC_ADDRESS = "0xcfd3166f7905c29076c540eeec3a51f28bb7d281"; // Replace with your deployed address
```

### 5.2 Configure Allowed University Domains *(Optional)*
By default, the local `.eml` parser accepts Montreal university domains. You can add or remove domains in `ALLOWED_DOMAINS`:

```javascript
const ALLOWED_DOMAINS = [
  "concordia.ca",
  "live.concordia.ca",
  "mcgill.ca",
  "mail.mcgill.ca",
  "umontreal.ca",
  "uqam.ca",
  "courrier.uqam.ca"
];
```

### 5.3 Verify ABI & Ethers.js CDN
- `MSC_ABI` in `frontend/app.js` already contains the human-readable signatures for all contract functions. No build step or ABI JSON export is needed.
- `frontend/index.html` loads `ethers.js v6.13.4` directly via CDN—no `npm install` is required.

---

## 6. Running the Application Locally

1. Open a terminal and navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Start Python's built-in HTTP server on port `8000`:
   ```bash
   python3 -m http.server 8000
   ```
   *(On Windows, if `python3` is not recognized, run `python -m http.server 8000`.)*
3. Open your browser and navigate to:
   ```text
   http://localhost:8000
   ```
4. Click **Connect MetaMask** in the top-right corner and approve the connection in MetaMask.
   - Switching accounts in MetaMask automatically refreshes the UI via the `accountsChanged` listener.

---

## 7. Preparing a Test `.eml` File

The **Student Portal** parses `.eml` files locally in the browser to extract the `From:` address, check for a `DKIM-Signature:` header, and compute the one-way `keccak256(email::semester)` nullifier.

- **Option A (Real University Email):**
  1. Open an email sent from a university address in Gmail.
  2. Click the three-dot menu (**⋮**) → **Show original** → **Download original** to save it as a `.eml` file.
- **Option B (Quick Demo Mode):**
  1. Create a plain text file named `test.eml` with:
     ```text
     From: student@concordia.ca
     DKIM-Signature: v=1; a=rsa-sha256; d=concordia.ca;
     Subject: Enrollment Confirmation
     ```
  2. Or upload any `.eml`/`.txt` file containing a `From:` line and check the **Demo toggle: allow any email domain** box in the UI.

---

## 8. End-to-End Execution Walkthrough

Follow these steps in order to verify every smart contract rule on-chain:

### Step 1: Record an Alumni Donation (`1. Alumni Donate` — Account 1)
1. Ensure MetaMask is connected to **Account 1 (Admin/Alumni)**.
2. Enter a **Donor Name** (e.g., `Concordia Alumni '21`), **CAD Amount** (e.g., `500.00`), and select a **Payment Method**.
3. Click **Pay & Record On-Chain** (`recordDonation()`) and confirm in MetaMask.
4. **Expected Result:** `Total Donated (CAD)` and `Available Pool (CAD)` update to `$500.00`, and a new row appears in the **Transparent On-Chain Donation Ledger**.

### Step 2: Approve a Campus Merchant (`4. University Admin` — Account 1)
1. Stay on **Account 1 (Admin)**.
2. Copy **Account 3's (Merchant)** wallet address from MetaMask and paste it into the **Campus vendor wallet address** field.
3. Click **Approve Merchant** (`setMerchant(addr, true)`) and confirm in MetaMask.
4. **Expected Result:** Status console confirms the vendor is approved.

### Step 3: Claim Student Stipend (`2. Student Portal` — Account 2)
1. Switch MetaMask to **Account 2 (Student)**.
2. Upload your `.eml` file. Verify that the local preview displays the domain, DKIM status, semester (`202601`), and `Private Nullifier`.
3. Click **Verify & Claim $100.00 MSC** (`claimStipend()`) and confirm in MetaMask.
4. **Expected Result:** `Your MSC Balance` becomes `$100.00 MSC` and `Available Pool (CAD)` drops by `$100.00`. Attempting to claim a second time with the same `.eml` file will revert with `"Already claimed this semester"`.

### Step 4: Test Closed-Loop Spending (`2. Student Portal` — Account 2)
1. **Valid Campus Purchase:** Paste **Account 3's (Merchant)** address into the recipient field, enter an amount (e.g., `15.50`), and click **Pay MSC** (`transfer()`).
   - **Expected Result:** Transaction succeeds; Student balance decreases by `$15.50 MSC`.
2. **Blocked P2P Transfer *(Optional)*:** Try sending MSC to **Account 1** (or any unapproved wallet).
   - **Expected Result:** Smart contract reverts with `"You can only spend MSC at approved campus vendors"`.

### Step 5: Redeem Merchant Balance for CAD (`3. Merchant POS` — Account 3)
1. Switch MetaMask to **Account 3 (Merchant)**. Confirm `Your MSC Balance` shows `$15.50 MSC`.
2. Enter an amount to redeem (e.g., `10.00`) and click **Redeem for CAD Payout** (`redeem()`).
3. **Expected Result:** `$10.00 MSC` is burned from the merchant's balance and `totalRedeemedCents` increments on-chain.

### Step 6: Simulate Graduation & Recycle Funds (`4. University Admin` — Account 1)
1. Switch MetaMask back to **Account 1 (Admin)**.
2. Paste **Account 2's (Student)** wallet address into the **Student wallet address to graduate** field.
3. Click **1. Simulate Graduation** (`simulateGraduation()`) and confirm in MetaMask.
   - *(Optional)* Switch to Account 2 and try paying the merchant—it will revert with `"Your MSC expired after graduation"`.
4. Click **2. Reclaim Expired MSC** (`reclaimExpired()`) and confirm in MetaMask.
5. **Expected Result:** The student's remaining MSC is burned and the exact CAD value is automatically restored to `Available Pool (CAD)`.

### Step 7: Audit on Sepolia Etherscan
Inspect your contract address and transaction hashes at:
```text
[https://sepolia.etherscan.io/address/](https://sepolia.etherscan.io/address/)<YOUR_CONTRACT_ADDRESS>
```
Confirm that zero personally identifiable information (name, email, or student ID) appears in any `claimStipend` transaction input data.

---

## 9. Troubleshooting

| Issue | Cause | Fix |
| :--- | :--- | :--- |
| **"MetaMask not found"** | Opened `index.html` via `file://` or MetaMask is disabled | Serve via `python3 -m http.server 8000` and open `http://localhost:8000` |
| **"Only university admin can..."** | Wrong MetaMask account selected | Switch to **Account 1** (the wallet that deployed the contract) |
| **"Not enough CAD in alumni pool"** | Pool has `< $100.00` available | Record a donation in **Tab 1** before claiming a stipend |
| **Transaction stuck or fails immediately** | MetaMask is not on Sepolia or has `0 SepETH` | Switch MetaMask to **Sepolia** and fund the active account from a faucet |
| **`.eml` domain rejected** | Email sender is not in `ALLOWED_DOMAINS` | Check **Demo toggle: allow any email domain** or add the domain in `app.js` |

---

## License

This project is licensed under the MIT License.
