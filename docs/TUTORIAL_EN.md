# ShadowLend User Guide

> A comprehensive guide for ShadowLend users — the privacy middleware layer for DeFi lending on Monad.

---

## Table of Contents

1. [Introduction to ShadowLend](#1-introduction-to-shadowlend)
2. [Core Concepts](#2-core-concepts)
3. [Getting Started](#3-getting-started)
4. [Main Interface](#4-main-interface)
5. [Deposit — Add Collateral](#5-deposit--add-collateral)
6. [Borrow — Take a Loan](#6-borrow--take-a-loan)
7. [Repay — Pay Back Debt](#7-repay--pay-back-debt)
8. [Withdraw — Remove Collateral](#8-withdraw--remove-collateral)
9. [Dashboard — Overview](#9-dashboard--overview)
10. [Settings — Configuration](#10-settings--configuration)
11. [Security & Privacy Tips](#11-security--privacy-tips)
12. [Frequently Asked Questions (FAQ)](#12-frequently-asked-questions-faq)

---

## 1. Introduction to ShadowLend

### What is ShadowLend?

ShadowLend is a **privacy middleware** layer that wraps lending protocols on Monad (Morpho V2, Curvance, TownSquare). Instead of interacting directly with lending protocols — where all information is publicly visible on-chain — you interact through ShadowLend to protect your financial privacy.

### Why do you need privacy?

On regular DeFi, **everything is public**:

- **Wallet address** — anyone can see which wallet is making transactions
- **Amounts** — everyone can see how much you deposit/borrow/withdraw
- **Lending positions** — anyone can see your collateral, debt, and health factor
- **Transaction links** — cash flows from deposit to withdrawal can be traced

This creates risks: front-running, targeted phishing, MEV extraction, and loss of financial privacy.

### What does ShadowLend hide?

| Information | Regular DeFi | ShadowLend |
|-------------|-------------|------------|
| Identity (wallet address) | Public | Hidden |
| Deposit/borrow/withdrawal amounts | Public | Hidden |
| Lending position (collateral, debt) | Public | Hidden |
| Link between deposit and withdrawal | Traceable | Unlinkable |

### Non-custodial — You stay in control

ShadowLend operates under a **non-custodial** model:

- You hold the **only secret key** — no one else has it
- The system **cannot freeze or seize** your funds
- You can always submit transactions yourself (self-relay) without any intermediary
- Smart contracts are verified on-chain with Zero-Knowledge proofs — no third-party trust required

---

## 2. Core Concepts

### Note

A **Note** represents your lending position in the system. Each note contains information about collateral, debt, asset, and protocol — but everything is encrypted. Notes follow the **UTXO** (Unspent Transaction Output) model: when you perform an operation (borrow, repay, withdraw), the old note is destroyed (nullified) and a new one is created.

### Commitment

A **Commitment** is an anonymous hash of a note, stored on the blockchain. It proves a note exists without revealing its contents. Only the holder of the secret key can "open" the commitment to read the note's information.

### Nullifier

A **Nullifier** is a unique value for each note, used to **prevent double-spending**. When you use a note (borrow, withdraw, repay), the nullifier is published on-chain. If someone tries to reuse an already-spent note, the system detects the duplicate nullifier and rejects the transaction.

### ZK Proof (Zero-Knowledge Proof)

A **ZK Proof** lets you prove that your operation is valid (e.g., "I have enough collateral to borrow") **without revealing** the specific amounts, your identity, or your position. The smart contract verifies the proof on-chain — if valid, the transaction proceeds; if not, it's rejected.

### Merkle Tree

A **Merkle Tree** is a data structure that holds all commitments in the system. With a depth of 20, the tree can hold over 1 million notes. When creating a ZK proof, you prove your commitment exists in the tree without revealing its exact position.

### Anonymity Set

The **Anonymity Set** is the group of users who deposited the same denomination (amount). The system cannot distinguish who is who within this group. The larger the anonymity set, the stronger the privacy — which is why ShadowLend uses fixed denominations.

### Denomination (Fixed Amount Tiers)

To maximize the anonymity set, ShadowLend uses **fixed denomination tiers**:

| Asset | Denominations |
|-------|--------------|
| ETH (WETH) | 0.1 / 1 / 10 / 100 ETH |
| Stablecoin (USDC) | 100 / 1,000 / 10,000 / 100,000 |

When everyone deposits the same amount, no one can distinguish which deposit belongs to whom.

### Health Factor

**Health Factor** measures how safe your borrowing position is:

```
Health Factor = (Collateral Value × Liquidation Threshold) / Debt Value
```

- **> 1.5**: Safe (green)
- **1.0 – 1.5**: Warning (yellow)
- **< 1.0**: Dangerous — may be liquidated (red)

### Relayer

A **Relayer** is a service that submits transactions to the blockchain on your behalf. Benefits:

- **Gasless**: You don't need ETH for gas — the relayer pays and deducts a small fee from your note
- **Anonymous**: Since the relayer submits the TX, your wallet address doesn't appear on-chain
- You can always **self-relay** if you prefer — the relayer is optional

---

## 3. Getting Started

### Step 1: Access the dApp

Open your browser and navigate to the ShadowLend dApp. The interface supports both desktop and mobile.

### Step 2: Connect Your Wallet

1. Click the **"Connect Wallet"** button in the top right corner
2. Select your wallet: MetaMask, Coinbase Wallet, WalletConnect, or other compatible wallets
3. Confirm the connection in your wallet

> **Note**: ShadowLend operates on **Monad** (chain ID 143) and **Monad Testnet** (chain ID 10143). If your wallet shows "Wrong Network", switch to the Monad network.

### Step 3: Sign a Message to Create Your Privacy Key

After connecting your wallet, ShadowLend will ask you to sign a message:

1. Your wallet (e.g., MetaMask) will display a popup requesting a signature
2. **Signing this message costs no gas** — it's an off-chain signature only
3. The signature is used to derive your unique **privacy key**

**Technical explanation**: Secret key = `keccak256(signature)`. This key is used to encrypt/decrypt your notes. No one else has this key unless they have access to your wallet.

### Step 4: Ready to Use

When you see the message **"Privacy key derived successfully"**, you're all set. The Dashboard will appear and you can start depositing, borrowing, repaying, or withdrawing.

---

## 4. Main Interface

### Navigation Bar

The navigation bar at the top includes 6 sections:

| Section | Function |
|---------|----------|
| **Dashboard** | Position overview, notes, balances, transaction history |
| **Deposit** | Add collateral to the system |
| **Borrow** | Take a loan against your collateral |
| **Repay** | Pay back your debt |
| **Withdraw** | Remove collateral |
| **Settings** | Wallet settings, configuration, key override |

### Theme (Light/Dark Mode)

Next to the navigation bar is a **theme toggle** button:

- **Dark** (default): Dark purple Monad-themed background, light text — comfortable for nighttime use
- **Light**: White background, dark text — easy to read during the day

Click the button to switch. Your preference is saved for future visits.

### Wallet Connection

The top right corner shows your wallet status:

- **Not connected**: "Connect Wallet" button
- **Connected**: Displays your account name and network icon

---

## 5. Deposit — Add Collateral

Depositing is the first step — you send tokens (collateral) into ShadowLend to create a private note.

### Steps

#### 1. Select Asset

Choose the token type you want to deposit from the dropdown:

- **WETH** (Wrapped ETH)
- **USDC**

Your wallet balance will be displayed below.

#### 2. Choose a Denomination or Enter a Custom Amount

You have two ways to enter an amount:

**Option 1 — Quick denomination select** (recommended):

Click one of the denomination buttons:

- ETH: **0.1 ETH** | **1 ETH** | **10 ETH** | **100 ETH**
- Stablecoin: **100** | **1K** | **10K** | **100K**

When clicked, the corresponding amount is automatically filled into the input field below. The selected button is highlighted.

> **Tip**: Using fixed denominations maximizes your anonymity set — when many people deposit the same amount, no one can tell whose deposit is whose.

**Option 2 — Enter a custom amount**:

Type an amount into the "Or enter custom amount" field. If a denomination was previously selected, it will be deselected.

> **Note**: Custom amounts provide weaker anonymity since fewer people deposit the same amount.

#### 3. Select Protocol

Choose which lending protocol to use:

- **Morpho V2**
- **Curvance**
- **TownSquare**

#### 4. Click Deposit

After clicking **"Deposit"**, the process involves:

1. **Generating ZK proof** — The system creates a ZK proof (a progress bar shows the %)
2. **Approve token** — MetaMask pops up requesting token approval (allowing the contract to transfer your tokens)
3. **Submit transaction** — A second MetaMask popup to confirm the deposit transaction
4. **Confirming** — Waiting for on-chain confirmation
5. **Confirmed** — Success! A toast notification appears

#### 5. Result

After a successful deposit:

- A **new note** appears on the Dashboard in the "Your Notes" table
- The **transaction** is recorded in the Transaction History
- The **anonymity set** may grow (if you used a fixed denomination)

### If Something Goes Wrong

If an error occurs during deposit, the interface displays an error message with a **"Retry"** button. Click Retry to start over.

---

## 6. Borrow — Take a Loan

Once you've deposited collateral, you can borrow tokens against its value.

### Steps

#### 1. Select a Note

Choose a note with collateral from the dropdown. Each note displays:

```
{shortened commitment} — {amount} collateral
```

#### 2. Enter Borrow Amount

Type the amount you want to borrow. Make sure the health factor after borrowing remains > 1.0 (recommended > 1.5).

#### 3. Enter Recipient Address

Enter the wallet address that will receive the borrowed tokens. This must be a valid Ethereum address (starts with `0x`, 40 hex characters).

> **Privacy tip**: Use a fresh address, unlinked to your deposit address, for maximum privacy.

#### 4. Click Borrow

The process:

1. **Generating ZK proof** — Creates a proof that you own the note and have sufficient health factor
2. **Submit transaction** — Confirm in MetaMask
3. **Confirming** → **Confirmed**

### Important Notes

- **Health factor must be sufficient**: If you try to borrow too much relative to your collateral, the transaction will revert
- The old note is nullified and a new note (with debt) is created
- The relayer deducts a small fee from the note (if using a relayer)

---

## 7. Repay — Pay Back Debt

Pay back part or all of your debt to increase your health factor or unlock collateral.

### Steps

#### 1. Select a Note with Debt

The dropdown only shows notes with debt > 0:

```
{shortened commitment} — Debt: {debt amount}
```

#### 2. Check Your Wallet Balance

After selecting a note, the interface shows your wallet balance for the debt token (e.g., USDC balance if you owe USDC).

#### 3. Enter Repayment Amount

Type the amount to repay, or click the **"Max"** button to repay the full debt.

> **Note**: The repayment amount cannot exceed the current debt.

#### 4. Click Repay

The process:

1. **Generating ZK proof**
2. **Approve token** — Allow the contract to transfer the repayment tokens from your wallet
3. **Submit transaction** — Confirm in MetaMask
4. **Confirming** → **Confirmed**

After a successful repayment, the note is updated with reduced debt and improved health factor.

---

## 8. Withdraw — Remove Collateral

Withdraw part or all of your collateral from ShadowLend.

### Steps

#### 1. Select a Note

Choose the note to withdraw from in the dropdown:

```
{shortened commitment} — {amount} available
```

#### 2. Enter Withdrawal Amount

Type the amount to withdraw. The amount cannot exceed the collateral in the note.

#### 3. Enter Recipient Address

Enter the wallet address that will receive the collateral. As with borrowing, this must be a valid Ethereum address.

> **Privacy warning**: **Do not** withdraw to the same address you deposited from! This creates a direct link between your deposit and withdrawal, breaking your privacy.

#### 4. Click Withdraw

The process:

1. **Generating ZK proof**
2. **Submit transaction** — Confirm in MetaMask
3. **Confirming** → **Confirmed**

### Important Notes

- **If you have debt**: You must repay all debt first or ensure the health factor remains > 1.0 after withdrawal
- **If you have no debt**: You can withdraw your entire collateral
- The old note is nullified. If you withdraw partially, a new note with the remaining collateral is created

---

## 9. Dashboard — Overview

The Dashboard is the main page displaying all your position information.

### Stats Cards (4 Summary Cards)

| Card | Meaning |
|------|---------|
| **Active Notes** | Number of currently active notes |
| **Total Collateral** | Total collateral value across all notes |
| **Total Debt** | Total debt value across all notes |
| **Anonymity Set** | Size of the anonymous group + strength badge (Strong/Moderate/Weak) |

### Wallet Balances (2 Balance Cards)

| Card | Meaning |
|------|---------|
| **WETH Balance** | WETH balance in your wallet (real-time updates) |
| **USDC Balance** | USDC balance in your wallet (2 decimal places) |

### Your Notes (Notes Table)

The table lists all your notes with the following columns:

| Column | Description |
|--------|-------------|
| **Commitment** | Shortened commitment hash |
| **Asset** | Token type (WETH, USDC) |
| **Amount** | Collateral amount |
| **Debt** | Debt amount (or empty if none) |
| **Status** | Status: active (green), spent (gray), pending (yellow) |

**Click on a note** to open the **Note Detail Panel** below, showing detailed information:

- Full **Commitment** (hex)
- **Asset** address
- **Collateral** amount
- **Debt** amount (or "None")
- **Health Factor** (if debt exists) — color-coded: green (safe), yellow (warning), red (danger)
- **Protocol** name (Morpho V2, Curvance, TownSquare)
- **Leaf Index** (position in the Merkle tree)
- **Status** badge

Click the note again or the close button to hide the panel.

### Transaction History

The table records all transactions with the following columns:

| Column | Description |
|--------|-------------|
| **Type** | Type: deposit, borrow, repay, withdraw, liquidate (each with a unique color) |
| **Tx Hash** | On-chain transaction hash |
| **Status** | pending, confirmed, failed |
| **Time** | Transaction timestamp |

### Data Synchronization

- The Dashboard **auto-refreshes** every 30 seconds
- Click the **Refresh** button to manually sync
- TX history data is saved in localStorage — it persists across browser sessions

---

## 10. Settings — Configuration

### Wallet Connection

- Shows connection status: **Connected** (green) or **Not Connected**
- If connected: displays your wallet address and a red **"Disconnect Wallet"** button
- If not connected: a **"Connect Wallet"** button

### Manual Key Override

For developers and testing purposes:

- Enter a secret key (hex, starting with `0x`) in the password field
- Click **"Set Key"** to override the current privacy key
- If the format is invalid, an error is shown

> **Warning**: This feature is for development only. In normal use, let the system derive the key from your wallet signature.

### Configuration

Displays system configuration (read-only):

| Item | Description |
|------|-------------|
| **RPC URL** | Address of the connected RPC node |
| **Vault Address** | PrivacyVault smart contract address |
| **Relayer URL** | Relayer service address (or "Not configured") |
| **Indexer URL** | Indexer service address |

### Transaction History

Lists all executed transactions, each showing: type, status, timestamp. If no transactions exist, displays "No transactions yet".

---

## 11. Security & Privacy Tips

### Maximizing Anonymity

1. **Always use fixed denominations** when depositing (0.1/1/10/100 ETH). Custom amounts are easier to identify.

2. **Wait for others to deposit** before withdrawing. The anonymity set needs to be large enough — if only you deposited 10 ETH and then withdraw immediately, everyone knows it's you.

3. **Use the relayer** instead of self-relaying. When using the relayer, your wallet address doesn't appear on-chain. Self-relaying reveals your msg.sender.

4. **Don't withdraw to the same address you deposited from**. This is the most common mistake — it creates a direct link between the two transactions.

5. **Use multiple small denominations** instead of one large one. For example: 10 deposits of 1 ETH is better than 1 deposit of 10 ETH (the 1 ETH anonymity set is usually larger).

### Protecting Your Secret Key

6. **Back up your secret key securely**. The secret key is derived from your wallet's signature — if you lose access to your original wallet, you lose the key and your funds. Store it safely (offline, encrypted).

7. **Never share your secret key** with anyone. Anyone with the key can see and control all your notes.

8. **Beware of phishing**. ShadowLend only requests one signature when you connect. If you see an unusual signature popup, reject it.

### View Keys

9. **View keys are optional**, used only when compliance disclosure is needed. A view key allows a third party (e.g., an auditor) to view note information without controlling funds.

10. View keys have multiple levels: **full** (view everything) and **scoped** (view a subset). Only grant the minimum access necessary.

---

## 12. Frequently Asked Questions (FAQ)

### "What happens if I lose my secret key?"

**Your funds will be permanently lost.** ShadowLend is non-custodial — no one can recover the key for you. The secret key is derived from your wallet's signature, so as long as you have access to your original wallet, you can re-derive the key by reconnecting and re-signing the message.

If you lose your original wallet: **funds cannot be recovered**. Always back up your wallet's seed phrase.

### "The denomination doesn't match the amount I want to deposit?"

You have two options:

1. **Split into multiple deposits** (recommended): For example, to deposit 25 ETH → deposit 10 ETH + 10 ETH + 1 ETH + 1 ETH + 1 ETH + 1 ETH + 1 ETH = 25 ETH across 7 transactions.

2. **Use a custom amount**: Enter 25 ETH directly. Faster, but weaker privacy since fewer people deposit the same amount.

### "What health factor is safe?"

| Health Factor | Assessment | Recommendation |
|--------------|------------|---------------|
| > 2.0 | Very safe | No worries |
| 1.5 – 2.0 | Safe | OK but monitor prices |
| 1.0 – 1.5 | Warning | Consider repaying or adding collateral |
| < 1.0 | Dangerous | **Will be liquidated** — repay immediately! |

We recommend keeping your health factor **above 1.5** to provide a safety buffer against price volatility.

### "Who pays for gas?"

There are two modes:

- **Via relayer** (default): The relayer pays gas, then deducts a small fee directly from your note (encoded in the ZK proof). You don't need ETH for gas.
- **Self-relay**: You submit the transaction yourself and pay gas with ETH in your wallet. Use this when the relayer is down or you want full control.

Currently on the dApp, transactions are sent directly from your wallet (self-relay via MetaMask).

### "Can ShadowLend be hacked?"

ShadowLend is designed with multiple layers of security:

- **Non-custodial**: The contract doesn't hold keys — even if the system is compromised, attackers can't take your funds
- **ZK proof verified on-chain**: Every operation must pass proof verification on the smart contract — forgery is impossible
- **Open-source & auditable**: The code is publicly available for inspection
- **Immutable verifiers**: Verification keys cannot be changed after deployment (or only through a 48-hour timelock)

However, no system is 100% secure. Remaining risks include: smart contract bugs, ZK circuit flaws, or dependency vulnerabilities. Only use funds you can afford to lose.

### "Can I use multiple types of tokens as collateral?"

Currently, each note holds only one asset type (WETH or USDC). If you want to use both, create separate notes for each. Multi-collateral support (multiple token types in a single note) is planned for a future version.

### "How long does proof generation take?"

ZK proof generation time depends on your device:

| Device | Estimated Time |
|--------|---------------|
| Powerful desktop | 3 – 5 seconds |
| Standard laptop | 5 – 10 seconds |
| Mobile | 10 – 20 seconds |

A progress bar shows the completion percentage and estimated time remaining.

---

*This document was last updated on 2026-02-28. If you have questions or feedback, please contact the ShadowLend development team.*
