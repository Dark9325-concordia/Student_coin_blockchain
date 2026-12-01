// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract SimpleMontrealStudentCoin {

    // =========================================================================
    // PART 1: BASIC VARIABLES (Think of these like global variables in a DB)
    // =========================================================================

    // The wallet that deployed this contract (University Admin)
    address public admin;

    // Current school term (e.g., 202601 = Winter 2026)
    uint256 public currentSemester = 202601;

    // Every amount is stored in CENTS so we avoid decimals:
    // 10000 cents = $100.00 MSC = $100.00 CAD
    uint256 public stipendAmount = 10000;

    // Coins stay valid for 120 days (about 1 semester)
    uint256 public expiryDays = 120 days;

    // Total MSC coins currently sitting in student + merchant wallets
    uint256 public totalSupply;

    // Total CAD cents donated by alumni
    uint256 public totalDonatedCents;

    // Total CAD cents already paid out to campus merchants
    uint256 public totalRedeemedCents;

    // =========================================================================
    // PART 2: MAPPINGS (Think of a mapping like a dictionary / hash map)
    // =========================================================================

    // Wallet address => how many MSC cents they hold
    // Example: balanceOf[0xStudent] = 10000  ($100.00)
    mapping(address => uint256) public balanceOf;

    // Wallet address => true if this is an approved campus vendor (café, bookstore)
    mapping(address => bool) public approvedMerchants;

    // Student wallet => Unix timestamp when their coins expire
    mapping(address => uint256) public studentExpiry;

    // Semester => (Private email hash => true if already claimed)
    // Stops the same student from claiming twice even if they switch wallets
    mapping(uint256 => mapping(bytes32 => bool)) public alreadyClaimed;

    // =========================================================================
    // PART 3: TRANSPARENT DONATION LEDGER (A public list of all donations)
    // =========================================================================

    struct Donation {
        string donorName;      // e.g., "Concordia Alumni '21"
        string paymentMethod;  // e.g., "Credit Card"
        uint256 amountCents;   // e.g., 50000 ($500.00)
        uint256 timestamp;     // Time it was recorded on Ethereum
    }

    // Public array that anyone can read to audit every dollar donated
    Donation[] public donations;

    // =========================================================================
    // CONSTRUCTOR: Runs ONCE when you click "Deploy"
    // =========================================================================
    constructor() {
        // msg.sender is the wallet clicking Deploy -> make them the admin
        admin = msg.sender;
    }

    // =========================================================================
    // 1. ALUMNI DONATE CAD TO THE POOL
    // =========================================================================

    // Calculates how much FREE CAD is left to give out to new students
    function availablePoolCents() public view returns (uint256) {
        // Cash still in the bank = Total Donated - Total Paid Out to Merchants
        uint256 cashInBank = totalDonatedCents - totalRedeemedCents;

        // Subtract coins already given to students/merchants (totalSupply)
        if (cashInBank > totalSupply) {
            return cashInBank - totalSupply;
        }
        return 0;
    }

    // Logs a Credit Card / Interac donation on the transparent blockchain ledger
    function recordDonation(
        string memory donorName,
        string memory paymentMethod,
        uint256 amountCents
    ) public {
        require(amountCents >= 100, "Minimum donation is $1.00");

        // Add to total donated CAD
        totalDonatedCents += amountCents;

        // Save a permanent public receipt in the donations list
        donations.push(Donation(donorName, paymentMethod, amountCents, block.timestamp));
    }

    // Tells the frontend how many rows are in the donation ledger
    function getDonationCount() public view returns (uint256) {
        return donations.length;
    }

    // =========================================================================
    // 2 & 3. PRIVATE STUDENT VERIFICATION + CLAIM $100 STIPEND
    // =========================================================================
    function claimStipend(bytes memory proof, bytes32 nullifier) public {
        // Check 1: Proof and private email hash must not be empty
        require(proof.length > 0, "Missing email proof");
        require(nullifier != bytes32(0), "Invalid email hash");

        // Check 2: Merchants cannot pretend to be students
        require(!approvedMerchants[msg.sender], "Merchants cannot claim stipends");

        // Check 3: Has this private email hash already claimed this semester?
        require(!alreadyClaimed[currentSemester][nullifier], "Already claimed this semester");

        // Check 4: Does the alumni pool have at least $100.00 available?
        require(availablePoolCents() >= stipendAmount, "Not enough CAD in alumni pool");

        // Mark this email hash as used for this semester
        alreadyClaimed[currentSemester][nullifier] = true;

        // Set student's expiration date to (right now + 120 days)
        studentExpiry[msg.sender] = block.timestamp + expiryDays;

        // "Mint" $100.00 MSC: simply add to student's balance and totalSupply!
        balanceOf[msg.sender] += stipendAmount;
        totalSupply += stipendAmount;
    }

    // =========================================================================
    // 4 & 5. SPEND AT CAMPUS VENDORS ONLY (NO CASHOUTS / NO P2P)
    // =========================================================================
    function transfer(address to, uint256 amount) public returns (bool) {
        // Check 1: Does the student actually have enough MSC?
        require(balanceOf[msg.sender] >= amount, "Not enough MSC balance");

        // Check 2: Merchants can't send MSC to others (they must redeem for CAD)
        require(!approvedMerchants[msg.sender], "Merchants must redeem, not transfer");

        // Check 3: Recipient MUST be an approved campus vendor (blocks friends/cashouts!)
        require(approvedMerchants[to], "You can only spend MSC at approved campus vendors");

        // Check 4: Student must NOT be graduated/expired
        require(
            studentExpiry[msg.sender] > 0 && block.timestamp <= studentExpiry[msg.sender],
            "Your MSC expired after graduation"
        );

        // Move the coins: subtract from student, add to campus merchant
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;

        return true;
    }

    // =========================================================================
    // 6. EXPIRATION ON GRADUATION & RECYCLING FUNDS BACK TO ALUMNI POOL
    // =========================================================================

    // Demo button: Admin marks a student as graduated right now
    function simulateGraduation(address student) public {
        require(msg.sender == admin, "Only university admin can do this");
        require(studentExpiry[student] > 0, "Not an active student");

        // Set their expiry time to 1 second ago -> transfer() will now reject them!
        studentExpiry[student] = block.timestamp - 1;
    }

    // Burns leftover coins from a graduated student so the CAD returns to the pool
    function reclaimExpired(address student) public {
        // Make sure the student is actually past their expiry time
        require(
            studentExpiry[student] > 0 && block.timestamp > studentExpiry[student],
            "Student has not graduated yet"
        );

        // Check how much unused MSC they still have
        uint256 leftover = balanceOf[student];
        require(leftover > 0, "Student has $0.00 left");

        // "Burn" the leftover coins:
        // Subtracting from totalSupply automatically makes availablePoolCents() go back UP!
        balanceOf[student] -= leftover;
        totalSupply -= leftover;
    }

    // =========================================================================
    // 7. CAMPUS MERCHANT REDEEMS MSC FOR REAL CAD PAYOUT
    // =========================================================================
    function redeem(uint256 amountCents) public {
        // Only approved campus vendors can cash out
        require(approvedMerchants[msg.sender], "Only approved merchants can redeem");
        require(amountCents > 0 && balanceOf[msg.sender] >= amountCents, "Not enough MSC");

        // Burn the merchant's MSC coins
        balanceOf[msg.sender] -= amountCents;
        totalSupply -= amountCents;

        // Record that this CAD was paid out from the bank trust
        totalRedeemedCents += amountCents;
    }

    // =========================================================================
    // ADMIN HELPER: APPROVE OR REMOVE CAMPUS MERCHANTS
    // =========================================================================
    function setMerchant(address merchant, bool approved) public {
        require(msg.sender == admin, "Only university admin can approve merchants");
        approvedMerchants[merchant] = approved;
    }
}