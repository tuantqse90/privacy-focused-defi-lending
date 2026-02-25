# ZK Privacy Middleware Layer for Monad DeFi Lending

## Technical Specification v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team
**Target Chain:** Monad (EVM-compatible)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Core Concepts](#3-core-concepts)
4. [User Flows](#4-user-flows)
5. [Smart Contract Specification](#5-smart-contract-specification)
6. [ZK Circuit Specification](#6-zk-circuit-specification)
7. [Off-chain Infrastructure](#7-off-chain-infrastructure)
8. [Security Considerations](#8-security-considerations)
9. [Integration Guide](#9-integration-guide)
10. [API Reference](#10-api-reference)

---

## 1. Executive Summary

### 1.1 Problem Statement

DeFi lending on Monad (and all EVM chains) is fully transparent. Every deposit, borrow, repayment, and liquidation is visible on-chain, leaking:

| Exposed Data | Risk |
|---|---|
| Wallet address | Links DeFi activity to identity |
| Collateral amount | Reveals net worth / exposure |
| Loan-to-value ratio | Enables targeted liquidation hunting |
| Repayment patterns | Informs MEV extraction strategies |
| Cross-protocol positions | Allows correlation of all activity |

Institutional participants and sophisticated users avoid DeFi lending—or use complex multi-wallet strategies—because this transparency creates adversarial information asymmetry: MEV searchers, liquidation bots, and competitors observe every position in real time.

### 1.2 Solution

The **ZK Privacy Middleware Layer** is a non-custodial privacy wrapper that sits between users and existing Monad lending protocols (Morpho V2, Curvance, TownSquare). Users deposit assets into a shared **PrivacyVault**, which issues ZK-committed "private notes" representing their position. All subsequent operations—borrow, repay, withdraw, liquidate—are executed via Zero-Knowledge proofs that verify the user's authority and position health **without revealing the user's identity or position details**.

**High-level flow:**

```
User → [ZK Proof] → PrivacyVault → Lending Protocol (Morpho/Curvance)
                          ↑
                     Relayer (gasless tx submission)
```

The user never interacts directly with the lending protocol. The PrivacyVault holds pooled funds, executes protocol calls on behalf of all users, and tracks individual positions via encrypted commitments in an on-chain Merkle tree.

### 1.3 Key Differentiators

| Feature | Tornado Cash | Aztec Connect (deprecated) | This System |
|---|---|---|---|
| DeFi-aware privacy | No (transfers only) | Yes | Yes |
| Lending support | No | Limited | Full (deposit/borrow/repay/withdraw/liquidate) |
| Health factor in ZK | N/A | No | Yes |
| Monad-native | No | No | Yes |
| Multi-protocol | N/A | Yes | Yes (Morpho, Curvance, TownSquare) |
| Gasless transactions | No | No | Yes (relayer) |
| Privacy-preserving liquidation | N/A | No | Yes |
| Circuit language | Circom | Noir (internal) | Noir |

### 1.4 Design Principles

1. **Non-custodial**: Users retain sole control via private keys and note secrets. The system cannot seize or freeze funds.
2. **Composable**: Any EVM lending protocol on Monad can be integrated via a standard adapter interface.
3. **Minimal trust**: No trusted setup (Noir uses Ultraplonk/Honk). The relayer is a convenience layer, not a trust assumption—users can self-relay.
4. **Protocol-equivalent risk**: Privacy users face the same lending risk as direct protocol users. The middleware adds no additional financial risk.
5. **Regulatory compatibility**: Compliance hooks can be added at the PrivacyVault level (e.g., view keys for auditors) without breaking the core privacy model.

---

## 2. Architecture Overview

### 2.1 System Components Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
│                                                                              │
│  ┌─────────────────────┐    ┌──────────────────┐    ┌───────────────────┐   │
│  │   Web Frontend       │    │  Proof Generator  │    │   Note Manager    │   │
│  │   (TypeScript/React) │◄──►│  (Noir WASM)      │    │   (Local Storage) │   │
│  └────────┬────────────┘    └──────┬───────────┘    └───────┬───────────┘   │
│           │                        │                        │               │
│           │      proof + public inputs                      │               │
│           └──────────┬─────────────┘                        │               │
│                      │                                      │               │
└──────────────────────┼──────────────────────────────────────┼───────────────┘
                       │                                      │
                       ▼                                      │
┌──────────────────────────────────────┐                      │
│         OFF-CHAIN SERVICES           │                      │
│                                      │                      │
│  ┌──────────────┐  ┌─────────────┐  │                      │
│  │   Relayer     │  │  Indexer     │  │                      │
│  │   Service     │  │  Service     │◄─┘ (reads note events) │
│  └──────┬───────┘  └──────┬──────┘  │                      │
│         │                 │         │                      │
│  ┌──────┴─────────────────┴──────┐  │                      │
│  │      Liquidation Bot          │  │                      │
│  └──────┬────────────────────────┘  │                      │
│         │                           │                      │
└─────────┼───────────────────────────┘                      │
          │                                                  │
          ▼                                                  │
┌──────────────────────────────────────────────────────────────────────────────┐
│                         MONAD BLOCKCHAIN                                     │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         ON-CHAIN CONTRACTS                             │  │
│  │                                                                        │  │
│  │  ┌─────────────────┐   ┌──────────────────┐   ┌────────────────────┐  │  │
│  │  │  PrivacyVault    │──►│  PositionManager  │──►│  ZKVerifier        │  │  │
│  │  │  (Entry Point)   │   │  (Merkle Tree)    │   │  (Proof Check)     │  │  │
│  │  └───────┬─────────┘   └──────────────────┘   └────────────────────┘  │  │
│  │          │                                                             │  │
│  │  ┌───────┴──────────┐                                                  │  │
│  │  │  Relayer.sol      │                                                  │  │
│  │  │  (Gasless Txns)   │                                                  │  │
│  │  └──────────────────┘                                                  │  │
│  │                                                                        │  │
│  │  ┌──────────────────────────────────────────────────────────────────┐  │  │
│  │  │                   LENDING ADAPTERS                               │  │  │
│  │  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │  │  │
│  │  │  │ MorphoAdapter │  │CurvanceAdapt │  │ TownSquareAdapter    │   │  │  │
│  │  │  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘   │  │  │
│  │  └─────────┼─────────────────┼──────────────────────┼──────────────┘  │  │
│  │            │                 │                      │                  │  │
│  └────────────┼─────────────────┼──────────────────────┼──────────────────┘  │
│               ▼                 ▼                      ▼                     │
│  ┌──────────────────┐ ┌────────────────┐ ┌─────────────────────────┐        │
│  │  Morpho V2       │ │  Curvance      │ │  TownSquare             │        │
│  │  (Lending Pool)  │ │  (Lending Pool)│ │  (Lending Pool)         │        │
│  └──────────────────┘ └────────────────┘ └─────────────────────────┘        │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 On-chain Components (Solidity)

| Contract | Purpose | Key Responsibility |
|---|---|---|
| `PrivacyVault.sol` | Main entry point for all user interactions | Receives deposits, dispatches operations to adapters, emits privacy events |
| `ZKVerifier.sol` | Verifies Noir proofs on-chain | Contains auto-generated Ultraplonk verifier; validates all proof submissions |
| `PositionManager.sol` | Manages the Merkle tree of note commitments | Inserts/removes commitments, tracks nullifiers, maintains tree roots |
| `Relayer.sol` | Handles gasless meta-transactions | Validates relayer signatures, forwards calls to PrivacyVault, manages fee accounting |
| `MorphoAdapter.sol` | Interfaces with Morpho V2 | Translates generic deposit/borrow/repay/withdraw calls to Morpho-specific calls |
| `CurvanceAdapter.sol` | Interfaces with Curvance | Same pattern as MorphoAdapter, Curvance-specific |
| `ILendingAdapter.sol` | Interface for all adapters | Defines the standard adapter interface |

### 2.3 ZK Layer (Noir Circuits)

All circuits are written in **Noir** (Aztec's ZK DSL) and compiled to Ultraplonk/Honk proving system. No trusted setup is required (universal reference string).

| Circuit | Purpose | Proving Time (est.) |
|---|---|---|
| `deposit.nr` | Proves a new note commitment is well-formed | ~2s |
| `borrow.nr` | Proves note ownership + health factor ≥ min | ~5s |
| `repay.nr` | Proves note ownership + correct debt reduction | ~4s |
| `withdraw.nr` | Proves note ownership + zero debt (full) or health factor ≥ min (partial) | ~5s |
| `liquidate.nr` | Proves position is unhealthy + correct liquidation math | ~6s |

### 2.4 Client-side Architecture

Proof generation happens entirely client-side in the browser via Noir's WASM backend. The client:

1. Stores note secrets in encrypted local storage (or hardware wallet in future versions)
2. Fetches current Merkle tree state from the Indexer
3. Generates the ZK proof locally
4. Submits proof + public inputs to the Relayer (or directly on-chain)

> **WARNING:** If the user loses their note secrets, they lose access to their funds. There is no recovery mechanism. A future version may support social recovery via Shamir's Secret Sharing.

### 2.5 Off-chain Infrastructure

| Service | Language | Purpose |
|---|---|---|
| Relayer | Python (FastAPI) | Submits transactions on behalf of users, pays gas, charges fees in deposited tokens |
| Indexer | Python (FastAPI) | Watches on-chain events, reconstructs Merkle tree state, serves tree data to clients |
| Liquidation Bot | Python (FastAPI) | Monitors position health via on-chain oracle prices, triggers ZK-based liquidations |

### 2.6 Component Interaction Sequence

```
Client                  Relayer              PrivacyVault         PositionManager      ZKVerifier         LendingAdapter
  │                        │                      │                     │                  │                    │
  │  1. Generate proof     │                      │                     │                  │                    │
  │──────────────────►     │                      │                     │                  │                    │
  │  (local, off-chain)    │                      │                     │                  │                    │
  │                        │                      │                     │                  │                    │
  │  2. Submit proof +     │                      │                     │                  │                    │
  │     public inputs      │                      │                     │                  │                    │
  │───────────────────────►│                      │                     │                  │                    │
  │                        │  3. Forward tx        │                     │                  │                    │
  │                        │─────────────────────►│                     │                  │                    │
  │                        │                      │  4. Verify proof    │                  │                    │
  │                        │                      │─────────────────────────────────────►  │                    │
  │                        │                      │                     │    bool valid     │                    │
  │                        │                      │◄─────────────────────────────────────  │                    │
  │                        │                      │                     │                  │                    │
  │                        │                      │  5. Update tree     │                  │                    │
  │                        │                      │────────────────────►│                  │                    │
  │                        │                      │                     │  (insert/nullify) │                    │
  │                        │                      │◄────────────────────│                  │                    │
  │                        │                      │                     │                  │                    │
  │                        │                      │  6. Execute on protocol                │                    │
  │                        │                      │──────────────────────────────────────────────────────────►  │
  │                        │                      │                     │                  │  (deposit/borrow)  │
  │                        │                      │◄──────────────────────────────────────────────────────────  │
  │                        │                      │                     │                  │                    │
  │                        │  7. Tx receipt        │                     │                  │                    │
  │                        │◄─────────────────────│                     │                  │                    │
  │  8. Confirmation       │                      │                     │                  │                    │
  │◄───────────────────────│                      │                     │                  │                    │
```

---

## 3. Core Concepts

### 3.1 Private Notes (ZK Commitments)

A **private note** represents a user's position in the lending protocol. It is a Pedersen commitment stored on-chain in a Merkle tree. The note encodes:

```
Note = {
    owner:       Field,    // Hash of user's secret key
    asset:       Field,    // Token address (encoded as field element)
    amount:      Field,    // Deposited collateral amount
    debt:        Field,    // Outstanding borrow amount
    debtAsset:   Field,    // Borrowed token address
    protocol:    Field,    // Lending protocol identifier (0=Morpho, 1=Curvance, 2=TownSquare)
    nonce:       Field,    // Random nonce for uniqueness
}
```

The **commitment** stored on-chain is:

```
commitment = Pedersen(owner, asset, amount, debt, debtAsset, protocol, nonce)
```

Only the commitment (a single field element, 32 bytes) is stored on-chain. The note's contents are known only to the note owner.

**Key properties:**
- **Hiding**: The commitment reveals nothing about the note contents (computational hiding from Pedersen).
- **Binding**: The owner cannot change the note contents after committing (computational binding from Pedersen).
- **Uniqueness**: The random nonce ensures two notes with identical fields produce different commitments.

### 3.2 Nullifiers and Double-Spend Prevention

When a note is "spent" (used in a borrow, repay, withdraw, or liquidation), a **nullifier** is published:

```
nullifier = Pedersen(secretKey, commitment, actionNonce)
```

The contract maintains a `mapping(bytes32 => bool) usedNullifiers`. Before processing any operation that consumes a note, the contract checks:

1. The nullifier has not been used before.
2. The ZK proof proves that the nullifier was correctly derived from a valid note.

This prevents double-spending: a note can only be nullified once. After nullification, a new note (with updated balances) is inserted into the Merkle tree.

**State transition pattern:**

```
[Old Note] → nullify → [Operation] → [New Note]
```

Every operation that modifies a position is modeled as:
1. Nullify the old note (prove ownership, publish nullifier)
2. Execute the operation on the lending protocol
3. Insert a new note with updated state

### 3.3 Merkle Tree for Note Management

All note commitments are stored in an **incremental Merkle tree** of depth 20 (supporting up to 2^20 = 1,048,576 notes).

```
                    Root
                   /    \
                 H01     H23
                / \     / \
              H0   H1  H2  H3
              |    |   |    |
             C0   C1  C2   C3   ← Note commitments (leaves)
```

| Parameter | Value |
|---|---|
| Tree depth | 20 |
| Max leaves | 1,048,576 |
| Hash function | Pedersen (Noir-native, SNARK-friendly) |
| Empty leaf value | `0x0` |
| Insertion | Append-only (new leaves added at next index) |

**Merkle proofs** allow a user to prove their note exists in the tree without revealing which leaf it is. The ZK circuit takes:
- The note contents (private)
- The Merkle path (private)
- The Merkle root (public, checked against on-chain root)

And proves: "I know a note whose commitment is a leaf in the tree with the given root."

The contract stores the **last N roots** (e.g., N=100) to allow for concurrent transactions—a proof generated against root R is still valid even if a few new insertions have occurred, as long as R is within the last 100 roots.

### 3.4 Health Factor Verification via ZK Proof

In lending protocols, the **health factor (HF)** determines whether a position is solvent:

```
HF = (collateralValue * liquidationThreshold) / debtValue
```

Where:
- `collateralValue = collateralAmount * collateralPrice`
- `debtValue = debtAmount * debtPrice`
- `liquidationThreshold` is protocol-defined (e.g., 0.825 for ETH on Morpho)

**The challenge:** The ZK circuit must verify HF ≥ 1.0 without revealing the collateral amount or debt amount.

**Our approach:**

1. **Oracle prices are public inputs** to the circuit, fetched from the lending protocol's oracle at transaction time.
2. The circuit privately computes:
   ```
   collateralValue = note.amount * publicOraclePrice_collateral
   debtValue = (note.debt + newBorrowAmount) * publicOraclePrice_debt
   assert collateralValue * liquidationThreshold >= debtValue
   ```
3. The on-chain verifier checks that the oracle prices used in the proof match the current on-chain oracle prices (within a tolerance window).

This proves the position remains healthy **without revealing the position size**.

> **NOTE:** Fixed-point arithmetic is used inside the circuit. All amounts are scaled by 10^18. Multiplication overflow is handled via Noir's native `u128` type with range checks.

### 3.5 Gasless Transactions via Relayer

Privacy is undermined if the user's wallet pays gas (linking their address to the transaction). The **relayer** solves this:

1. User generates a ZK proof off-chain.
2. User sends the proof + public inputs to the Relayer via HTTPS.
3. The Relayer submits the transaction on-chain using its own wallet, paying gas.
4. The Relayer deducts a fee from the user's note (encoded in the ZK proof).

**Fee mechanism:**
- The ZK circuit encodes a `relayerFee` field in the new note.
- The new note's amount is reduced by the fee: `newAmount = oldAmount - relayerFee`.
- The fee is transferred to the relayer's address on-chain.
- The circuit constrains: `relayerFee <= maxFee` (user-specified cap).

**Self-relay option:** Users can always bypass the Relayer and submit transactions from a fresh wallet funded via a bridge or CEX withdrawal. The Relayer is a convenience, not a requirement.

---

## 4. User Flows

### 4.1 Deposit Flow

The deposit flow converts public tokens into a private note with collateral deposited into a lending protocol.

```
User's Wallet                    PrivacyVault                  Morpho (via Adapter)
     │                                │                              │
     │  1. approve(vault, amount)     │                              │
     │───────────────────────────────►│                              │
     │                                │                              │
     │  2. deposit(commitment,        │                              │
     │     amount, asset, proof)      │                              │
     │───────────────────────────────►│                              │
     │                                │  3. Verify deposit proof     │
     │                                │  (via ZKVerifier)            │
     │                                │                              │
     │                                │  4. Insert commitment        │
     │                                │  into Merkle tree            │
     │                                │                              │
     │                                │  5. Supply collateral        │
     │                                │─────────────────────────────►│
     │                                │                              │
     │                                │  6. Receive receipt token    │
     │                                │◄─────────────────────────────│
     │                                │                              │
     │  7. Emit NoteCreated event     │                              │
     │◄───────────────────────────────│                              │
```

**Step-by-step:**

1. **Token Approval**: User approves `PrivacyVault` to spend `amount` of `asset`.
2. **Generate Deposit Proof**: Client-side, user creates a note and generates a ZK proof that the commitment is well-formed (i.e., the committed amount matches the deposited amount).
3. **Call `deposit()`**: User calls `PrivacyVault.deposit()` with:
   - `commitment`: The note commitment (bytes32)
   - `amount`: The deposit amount (public, since it's visible in the token transfer)
   - `asset`: The token address
   - `protocol`: Which lending protocol to use
   - `proof`: The ZK proof
4. **Verify Proof**: `ZKVerifier` checks the proof.
5. **Insert Commitment**: `PositionManager` inserts the commitment into the Merkle tree.
6. **Forward to Protocol**: `PrivacyVault` calls the appropriate `LendingAdapter` to supply collateral to the lending protocol.
7. **Event Emission**: `NoteCreated(commitment, merkleIndex, timestamp)` is emitted.

> **PRIVACY NOTE:** The deposit step is partially public—the depositor's address and amount are visible. Privacy begins after deposit. This is analogous to Tornado Cash deposits. To maximize privacy, users should deposit common amounts (e.g., 1 ETH, 10 ETH) and wait before performing subsequent operations.

### 4.2 Borrow Flow

The borrow flow allows a user to take a loan against their private collateral, receiving funds at a **different** (unlinkable) address.

```
Client (off-chain)           Relayer              PrivacyVault           Morpho
     │                          │                      │                    │
     │  1. Fetch Merkle state   │                      │                    │
     │  from Indexer            │                      │                    │
     │                          │                      │                    │
     │  2. Generate borrow      │                      │                    │
     │  proof locally           │                      │                    │
     │                          │                      │                    │
     │  3. Send proof to        │                      │                    │
     │  relayer                 │                      │                    │
     │─────────────────────────►│                      │                    │
     │                          │  4. Submit tx         │                    │
     │                          │─────────────────────►│                    │
     │                          │                      │  5. Verify proof   │
     │                          │                      │  (ZKVerifier)      │
     │                          │                      │                    │
     │                          │                      │  6. Check nullifier│
     │                          │                      │  not used          │
     │                          │                      │                    │
     │                          │                      │  7. Nullify old    │
     │                          │                      │  note              │
     │                          │                      │                    │
     │                          │                      │  8. Insert new     │
     │                          │                      │  note (with debt)  │
     │                          │                      │                    │
     │                          │                      │  9. Borrow from    │
     │                          │                      │  protocol          │
     │                          │                      │─────────────────►  │
     │                          │                      │                    │
     │                          │                      │  10. Send borrowed │
     │                          │                      │  tokens to         │
     │                          │                      │  recipient addr    │
     │                          │                      │  (from proof)      │
     │                          │                      │                    │
     │  11. Confirmation        │                      │                    │
     │◄─────────────────────────│                      │                    │
```

**ZK proof proves (without revealing):**
- The user owns a valid note in the Merkle tree
- The nullifier is correctly derived from that note
- The new note has correctly updated debt balance
- The health factor after borrowing is ≥ minimum threshold
- The relayer fee is within the user-specified cap
- The recipient address is the one the user chose

**Public inputs to the proof:**
- `merkleRoot` (must match a recent on-chain root)
- `nullifier` (published to prevent double-spend)
- `newCommitment` (the updated note with debt)
- `borrowAmount` (amount being borrowed)
- `recipientAddress` (where borrowed tokens go)
- `oraclePriceCollateral` (current collateral price)
- `oraclePriceDebt` (current debt asset price)
- `relayerAddress` (who gets the fee)
- `relayerFee` (fee amount)

### 4.3 Repay Flow

The repay flow reduces the debt on a private note.

```
User (fresh wallet)          Relayer              PrivacyVault           Morpho
     │                          │                      │                    │
     │  1. approve(vault, amt)  │                      │                    │
     │──────────────────────────────────────────────► │                    │
     │                          │                      │                    │
     │  2. Generate repay proof │                      │                    │
     │  (off-chain)             │                      │                    │
     │                          │                      │                    │
     │  3. Submit proof +       │                      │                    │
     │  repayment tokens        │                      │                    │
     │─────────────────────────►│                      │                    │
     │                          │  4. Forward tx        │                    │
     │                          │─────────────────────►│                    │
     │                          │                      │  5. Verify proof   │
     │                          │                      │  6. Nullify old    │
     │                          │                      │  7. Insert new     │
     │                          │                      │     note (less     │
     │                          │                      │     debt)          │
     │                          │                      │  8. Repay protocol │
     │                          │                      │─────────────────►  │
     │                          │                      │                    │
     │  9. Confirmation         │                      │                    │
     │◄─────────────────────────│                      │                    │
```

**Key detail:** Repayment tokens come from a potentially different wallet than the original depositor. The ZK proof ensures the debt reduction matches the tokens provided, but does not link the repayer to the original position.

**ZK proof proves:**
- Ownership of a valid note with existing debt
- The new note's debt = old debt - repayAmount
- The new commitment is correctly formed
- If partial repay: health factor still valid

### 4.4 Withdraw Flow

The withdraw flow removes collateral from the lending protocol and sends it to a specified recipient address.

```
Client (off-chain)           Relayer              PrivacyVault           Morpho
     │                          │                      │                    │
     │  1. Generate withdraw    │                      │                    │
     │  proof                   │                      │                    │
     │                          │                      │                    │
     │  2. Submit proof         │                      │                    │
     │─────────────────────────►│                      │                    │
     │                          │  3. Forward tx        │                    │
     │                          │─────────────────────►│                    │
     │                          │                      │  4. Verify proof   │
     │                          │                      │  5. Nullify note   │
     │                          │                      │  6. Withdraw from  │
     │                          │                      │  protocol          │
     │                          │                      │─────────────────►  │
     │                          │                      │                    │
     │                          │                      │◄─────────────────  │
     │                          │                      │                    │
     │                          │                      │  7. Send tokens to │
     │                          │                      │  recipient         │
     │                          │                      │                    │
     │  8. Confirmation         │                      │                    │
     │◄─────────────────────────│                      │                    │
```

**Two variants:**

| Variant | Condition | Result |
|---|---|---|
| Full withdrawal | `note.debt == 0` | Note is nullified, no new note inserted, all collateral sent to recipient |
| Partial withdrawal | `note.debt > 0` | Note is nullified, new note with reduced amount inserted, health factor must remain ≥ min |

**ZK proof proves:**
- Note ownership and Merkle membership
- For full withdrawal: debt is zero
- For partial withdrawal: health factor ≥ min after reducing collateral
- Recipient address matches user's intent
- Withdrawal amount ≤ note.amount

### 4.5 Liquidation Flow (Privacy-Preserving)

Liquidation is necessary for protocol health, but traditionally it exposes the liquidated user's position. Our approach allows **anyone** to trigger a liquidation by proving a position is unhealthy, without revealing whose position it is beyond what is strictly necessary.

```
Liquidation Bot              PrivacyVault           PositionManager       Morpho
     │                            │                       │                  │
     │  1. Monitor oracle prices  │                       │                  │
     │  2. Identify unhealthy     │                       │                  │
     │     notes (off-chain)      │                       │                  │
     │                            │                       │                  │
     │  3. Generate liquidation   │                       │                  │
     │     proof                  │                       │                  │
     │                            │                       │                  │
     │  4. liquidate(proof,       │                       │                  │
     │     publicInputs)          │                       │                  │
     │───────────────────────────►│                       │                  │
     │                            │  5. Verify proof      │                  │
     │                            │  6. Nullify unhealthy │                  │
     │                            │     note              │                  │
     │                            │──────────────────────►│                  │
     │                            │                       │                  │
     │                            │  7. Execute liquidation│                  │
     │                            │  on protocol          │                  │
     │                            │──────────────────────────────────────►   │
     │                            │                       │                  │
     │                            │  8. Insert new note   │                  │
     │                            │  (reduced collateral, │                  │
     │                            │   reduced debt)       │                  │
     │                            │──────────────────────►│                  │
     │                            │                       │                  │
     │  9. Liquidation bonus      │                       │                  │
     │◄───────────────────────────│                       │                  │
```

**How the Liquidation Bot knows about positions:**

The Liquidation Bot does NOT have access to individual note contents. Instead, it operates on **encrypted position data**:

1. When a note is created, the client optionally encrypts position metadata with a **shared liquidation key** (derived from a public key embedded in the contract).
2. The Liquidation Bot holds the corresponding private key and can decrypt position metadata to monitor health factors.
3. When a position becomes unhealthy, the bot generates a liquidation proof.

> **TODO:** Finalize the liquidation key distribution mechanism. Options:
> - Threshold decryption (N-of-M key holders)
> - Timelock encryption (position data becomes readable after a delay)
> - Optimistic approach (positions self-report health; challenges prove unhealthiness)

**ZK proof proves:**
- A note exists in the Merkle tree
- At current oracle prices, the note's health factor < 1.0
- The liquidation amount respects the protocol's liquidation parameters (close factor, liquidation bonus)
- The new note correctly reflects post-liquidation state

---

## 5. Smart Contract Specification

### 5.1 PrivacyVault.sol

**Purpose:** Main entry point for all privacy-preserving lending operations. Holds pooled user funds and coordinates between ZK verification, position management, and lending protocol adapters.

#### State Variables

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract PrivacyVault {
    // --- Immutables ---
    IZKVerifier public immutable zkVerifier;
    IPositionManager public immutable positionManager;
    address public immutable relayerContract;

    // --- Protocol Registry ---
    /// @notice Maps protocol ID to adapter address
    mapping(uint256 => ILendingAdapter) public adapters;

    /// @notice Number of registered adapters
    uint256 public adapterCount;

    // --- Deposit Denomination Sets ---
    /// @notice Allowed deposit amounts per asset for anonymity set size
    /// @dev mapping(asset => denomination => allowed)
    mapping(address => mapping(uint256 => bool)) public allowedDenominations;

    // --- Admin ---
    address public owner;
    bool public paused;

    // --- Fee ---
    /// @notice Protocol fee in basis points (e.g., 30 = 0.3%)
    uint256 public protocolFeeBps;
    address public feeRecipient;
}
```

#### Functions

| Function | Params | Returns | Description |
|---|---|---|---|
| `deposit` | `bytes32 commitment, uint256 amount, address asset, uint256 protocolId, bytes proof, bytes32[] publicInputs` | — | Accepts tokens from user, verifies deposit proof, inserts commitment into Merkle tree, supplies collateral to lending protocol via adapter |
| `borrow` | `bytes proof, bytes32[] publicInputs` | — | Verifies borrow proof (ownership, health factor, nullifier), nullifies old note, inserts new note, borrows from protocol, sends tokens to recipient |
| `repay` | `bytes proof, bytes32[] publicInputs, uint256 repayAmount, address repayAsset` | — | Accepts repayment tokens, verifies repay proof, nullifies old note, inserts new note, repays debt on protocol |
| `withdraw` | `bytes proof, bytes32[] publicInputs` | — | Verifies withdrawal proof, nullifies old note, optionally inserts new note, withdraws from protocol, sends tokens to recipient |
| `liquidate` | `bytes proof, bytes32[] publicInputs` | — | Verifies liquidation proof (unhealthy position), nullifies old note, executes liquidation on protocol, inserts new note, sends liquidation bonus to caller |
| `registerAdapter` | `uint256 protocolId, address adapter` | — | (Admin) Registers a new lending protocol adapter |
| `setAllowedDenomination` | `address asset, uint256 amount, bool allowed` | — | (Admin) Configures allowed deposit denominations for an asset |
| `pause` / `unpause` | — | — | (Admin) Emergency circuit breaker |

#### Events

```solidity
event NoteCreated(
    bytes32 indexed commitment,
    uint256 merkleIndex,
    uint256 timestamp
);

event NoteNullified(
    bytes32 indexed nullifier,
    uint256 timestamp
);

event Deposit(
    bytes32 indexed commitment,
    uint256 amount,
    address indexed asset,
    uint256 indexed protocolId
);

event Borrow(
    bytes32 indexed nullifier,
    bytes32 indexed newCommitment,
    uint256 borrowAmount,
    address recipientAddress
);

event Repay(
    bytes32 indexed nullifier,
    bytes32 indexed newCommitment,
    uint256 repayAmount
);

event Withdrawal(
    bytes32 indexed nullifier,
    bytes32 indexed newCommitment,  // bytes32(0) if full withdrawal
    uint256 withdrawAmount,
    address recipientAddress
);

event Liquidation(
    bytes32 indexed nullifier,
    bytes32 indexed newCommitment,
    uint256 liquidatedCollateral,
    uint256 liquidatedDebt,
    address indexed liquidator
);

event AdapterRegistered(uint256 indexed protocolId, address adapter);
```

#### Error Cases

```solidity
error InvalidProof();
error NullifierAlreadyUsed(bytes32 nullifier);
error MerkleRootNotRecent(bytes32 root);
error UnsupportedProtocol(uint256 protocolId);
error InvalidDenomination(address asset, uint256 amount);
error ContractPaused();
error InsufficientRelayerFee();
error OraclePriceMismatch(uint256 proofPrice, uint256 currentPrice);
error Unauthorized();
```

---

### 5.2 ZKVerifier.sol

**Purpose:** Router contract that delegates ZK proof verification to per-circuit Noir-generated Ultraplonk verifier contracts. Each circuit has its own verifier with the verification key baked into bytecode.

#### Architecture (Router Pattern)

```
PrivacyVault -> ZKVerifier.verify(circuitId, proof, pis)
                    | lookup circuitVerifiers[circuitId]
                    | staticcall
                DepositVerifier.verify(proof, pis)   <- Noir-generated, VK in bytecode
```

Each Noir-generated verifier (~13.8KB bytecode) is deployed independently and registered with `setCircuitVerifier()`. The Noir-generated code is kept unmodified for auditability.

#### State Variables

```solidity
contract ZKVerifier is Ownable {
    uint256 public constant CIRCUIT_DEPOSIT    = 0;
    uint256 public constant CIRCUIT_BORROW     = 1;
    uint256 public constant CIRCUIT_REPAY      = 2;
    uint256 public constant CIRCUIT_WITHDRAW   = 3;
    uint256 public constant CIRCUIT_LIQUIDATE  = 4;
    uint256 public constant NUM_CIRCUITS       = 5;

    mapping(uint256 => address) public circuitVerifiers;  // per-circuit verifier addresses
    mapping(uint256 => bytes) public verificationKeys;    // legacy fallback VKs
}
```

#### Functions

| Function | Params | Returns | Description |
|---|---|---|---|
| `verify` | `uint256 circuitId, bytes proof, bytes32[] publicInputs` | `bool` | Routes proof to per-circuit verifier via staticcall. Validates public input count. Falls back to legacy VK placeholder if no circuit verifier is set. |
| `setCircuitVerifier` | `uint256 circuitId, address verifier` | — | (Admin) Registers a Noir-generated verifier contract for a circuit. |
| `setVerificationKey` | `uint256 circuitId, bytes vk` | — | (Admin) Legacy: sets a verification key for fallback mode. |
| `getVerificationKey` | `uint256 circuitId` | `bytes` | Returns the legacy verification key for a circuit. |

#### Events

```solidity
event VerificationKeyUpdated(uint256 indexed circuitId, bytes32 vkHash);
event ProofVerified(uint256 indexed circuitId, bool result);
event CircuitVerifierUpdated(uint256 indexed circuitId, address verifier);
```

#### Error Cases

```solidity
error VerificationKeyNotSet(uint256 circuitId);
error InvalidCircuitId(uint256 circuitId);
error ProofVerificationFailed();
error InvalidPublicInputCount(uint256 circuitId, uint256 expected, uint256 actual);
error CircuitVerifierNotSet(uint256 circuitId);
```

#### Gas Cost (Real Proof Verification)

| Operation | Gas | Notes |
|---|---|---|
| Real deposit proof via router | ~393K | BN254 precompiles (ecAdd, ecMul, ecPairing) |
| Direct verifier call | ~382K | No router overhead |

> **NOTE:** Verifier contracts are generated by `bb contract` (Barretenberg 0.58.0) from Noir 0.36.0 circuit artifacts. They are compiled separately with `solc --optimize` (without `via_ir`) due to Yul stack layout incompatibility with heavy inline assembly.

---

### 5.3 PositionManager.sol

**Purpose:** Manages the incremental Merkle tree of note commitments and the nullifier set. This is the core data structure that enables private note management.

#### State Variables

```solidity
contract PositionManager {
    // --- Merkle Tree ---
    /// @notice Depth of the Merkle tree
    uint256 public constant TREE_DEPTH = 20;

    /// @notice Maximum number of leaves
    uint256 public constant MAX_LEAVES = 2**20;  // 1,048,576

    /// @notice Current number of inserted leaves
    uint256 public nextLeafIndex;

    /// @notice Filled subtrees for incremental insertion
    /// @dev filledSubtrees[i] = the hash at level i of the last filled subtree
    bytes32[20] public filledSubtrees;

    /// @notice The current Merkle root
    bytes32 public currentRoot;

    /// @notice Historical roots for concurrent proof validation
    /// @dev Circular buffer of the last ROOTS_HISTORY_SIZE roots
    bytes32[100] public rootHistory;
    uint256 public currentRootIndex;
    uint256 public constant ROOTS_HISTORY_SIZE = 100;

    // --- Nullifiers ---
    /// @notice Set of used nullifiers
    mapping(bytes32 => bool) public usedNullifiers;

    // --- Access Control ---
    /// @notice Only PrivacyVault can modify state
    address public immutable vault;

    // --- Precomputed Zero Hashes ---
    /// @notice Zero hashes for each tree level (precomputed at deployment)
    bytes32[20] public zeroHashes;
}
```

#### Functions

| Function | Params | Returns | Description |
|---|---|---|---|
| `insertLeaf` | `bytes32 commitment` | `uint256 index` | Inserts a new commitment into the Merkle tree. Returns the leaf index. Updates the root. Only callable by PrivacyVault. |
| `markNullified` | `bytes32 nullifier` | — | Marks a nullifier as used. Reverts if already used. Only callable by PrivacyVault. |
| `isKnownRoot` | `bytes32 root` | `bool` | Checks if a root is in the recent root history. Used by PrivacyVault to validate proofs against recent (not necessarily current) roots. |
| `isNullified` | `bytes32 nullifier` | `bool` | Checks if a nullifier has been used. |
| `getRoot` | — | `bytes32` | Returns the current Merkle root. |
| `getLeafIndex` | — | `uint256` | Returns the next available leaf index. |

#### Events

```solidity
event LeafInserted(bytes32 indexed commitment, uint256 index, bytes32 newRoot);
event NullifierMarked(bytes32 indexed nullifier);
```

#### Error Cases

```solidity
error TreeFull();
error NullifierAlreadyUsed(bytes32 nullifier);
error OnlyVault();
error RootNotKnown(bytes32 root);
```

#### Merkle Tree Implementation Details

The incremental Merkle tree uses the algorithm from Tornado Cash, adapted for Pedersen hashing:

```solidity
function insertLeaf(bytes32 commitment) external onlyVault returns (uint256) {
    require(nextLeafIndex < MAX_LEAVES, TreeFull());

    uint256 index = nextLeafIndex;
    bytes32 currentHash = commitment;

    for (uint256 i = 0; i < TREE_DEPTH; i++) {
        if (index % 2 == 0) {
            // Left child: pair with zero hash
            filledSubtrees[i] = currentHash;
            currentHash = pedersenHash(currentHash, zeroHashes[i]);
        } else {
            // Right child: pair with filled subtree
            currentHash = pedersenHash(filledSubtrees[i], currentHash);
        }
        index /= 2;
    }

    currentRootIndex = (currentRootIndex + 1) % ROOTS_HISTORY_SIZE;
    rootHistory[currentRootIndex] = currentHash;
    currentRoot = currentHash;
    nextLeafIndex++;

    emit LeafInserted(commitment, nextLeafIndex - 1, currentHash);
    return nextLeafIndex - 1;
}
```

> **TODO:** Evaluate using Poseidon hash instead of Pedersen for gas efficiency. Poseidon is cheaper in-circuit but requires a Solidity implementation. Pedersen is natively supported in Noir but more expensive on-chain.

---

### 5.4 Relayer.sol

**Purpose:** Manages gasless meta-transactions. Validates that relayed transactions include appropriate fees and prevents replay attacks.

#### State Variables

```solidity
contract Relayer {
    // --- Authorized Relayers ---
    /// @notice Set of authorized relayer addresses
    mapping(address => bool) public authorizedRelayers;

    // --- Nonces ---
    /// @notice Nonces for replay protection
    mapping(bytes32 => bool) public usedRelayNonces;

    // --- Fee Configuration ---
    /// @notice Minimum fee per operation type (in wei equivalent)
    mapping(uint256 => uint256) public minFees;  // operationType => minFee

    // --- References ---
    address public immutable vault;
    address public owner;

    // --- Operation Types ---
    uint256 public constant OP_BORROW    = 1;
    uint256 public constant OP_REPAY     = 2;
    uint256 public constant OP_WITHDRAW  = 3;
    uint256 public constant OP_LIQUIDATE = 4;
}
```

#### Functions

| Function | Params | Returns | Description |
|---|---|---|---|
| `relay` | `uint256 opType, bytes proof, bytes32[] publicInputs, bytes relayerSig` | — | Validates the relayer signature, checks fee adequacy, forwards the call to PrivacyVault, transfers fee to relayer |
| `addRelayer` | `address relayer` | — | (Admin) Authorizes a new relayer address |
| `removeRelayer` | `address relayer` | — | (Admin) Removes a relayer address |
| `setMinFee` | `uint256 opType, uint256 fee` | — | (Admin) Sets minimum fee for an operation type |
| `withdrawFees` | `address token, uint256 amount, address to` | — | (Admin) Withdraws accumulated fees |

#### Events

```solidity
event Relayed(
    address indexed relayer,
    uint256 indexed opType,
    bytes32 nullifier,
    uint256 fee
);

event RelayerAdded(address indexed relayer);
event RelayerRemoved(address indexed relayer);
event MinFeeUpdated(uint256 indexed opType, uint256 fee);
```

#### Error Cases

```solidity
error UnauthorizedRelayer(address relayer);
error InsufficientFee(uint256 provided, uint256 required);
error RelayNonceAlreadyUsed(bytes32 nonce);
error InvalidRelayerSignature();
error RelayFailed(bytes reason);
```

### 5.5 ViewKeyRegistry.sol

**Purpose:** On-chain registry for voluntary view key disclosure. Enables Tier 2 opt-in compliance — users register Ed25519 view keys that auditors/regulators can use to decrypt position data without breaking privacy for everyone else.

**Design:** Immutable contract (not upgradeable), Ownable pattern. Follows the same deployment model as LiquidationKeyRegistry.

**Key Hierarchy (off-chain, HKDF-SHA256):**
```
msk = HKDF(seed, "zk-privacy-middleware/master/v1")
  ├─ fullViewKey     = HKDF(msk, "view-full/v1")     → Ed25519 keypair
  ├─ incomingViewKey = HKDF(msk, "view-incoming/v1")  → Ed25519 keypair
  └─ vkdk = HKDF(msk, "view-derive/v1")
       └─ scopedViewKey = HKDF(vkdk, "scoped/{start}/{end}/{asset}") → Ed25519 keypair
```

**Note Encryption:** ChaCha20-Poly1305
- Key: `HKDF(viewKeyPrivate, "note-encryption/v1")`
- Nonce: `commitment[0:12]`
- AAD: `commitment` (full 32 bytes)

**Storage:**
```solidity
mapping(bytes32 => address) public noteDepositor;      // commitment → depositor
mapping(address => ViewKeyRegistration[]) _viewKeys;    // depositor → keys
mapping(address => ViewKeyDelegation[]) _delegations;   // depositor → delegations
mapping(address => ViewKeyDelegation[]) _auditorDelegations; // auditor → delegations
```

**Functions:**
| Function | Access | Description |
|---|---|---|
| `registerDepositor(bytes32)` | Anyone | Record note ownership (msg.sender = depositor) |
| `registerViewKey(bytes32,uint8,uint256,uint256,bytes32)` | Anyone | Register FULL or SCOPED view key |
| `revokeViewKey(uint256)` | Key owner | Deactivate a registered view key |
| `delegateViewKey(address,bytes32,uint256)` | Anyone | Grant auditor access to view key |
| `getViewKeys(address)` | View | All keys (including revoked) |
| `getActiveViewKeys(address)` | View | Only active keys |
| `getAuditorDelegations(address)` | View | Delegations received by auditor |

**Events:** `ViewKeyRegistered`, `ViewKeyRevoked`, `ViewKeyDelegated`, `DepositorRegistered`

**Custom Errors:** `EmptyViewKey`, `InvalidTimeRange`, `NotDepositor`, `ViewKeyNotFound`, `ViewKeyAlreadyRevoked`, `DepositorAlreadyRegistered`

---

## 6. ZK Circuit Specification

### 6.1 Overview

All circuits are written in Noir and compiled to the Ultraplonk proving system. The proving backend runs client-side via WASM (noir_wasm) or natively via `nargo prove`.

### 6.2 Deposit Circuit (`deposit.nr`)

The deposit circuit proves that a note commitment is well-formed and matches the public deposit parameters.

```noir
// deposit.nr

use dep::std::hash::pedersen_hash;

fn main(
    // === Private Inputs ===
    owner: Field,              // Hash of user's secret key
    nonce: Field,              // Random nonce

    // === Public Inputs ===
    commitment: pub Field,     // The commitment to verify
    amount: pub Field,         // Deposit amount (publicly visible)
    asset: pub Field,          // Token address (as field)
    protocol: pub Field        // Protocol ID
) {
    // Constraint 1: Commitment is correctly computed
    let computed = pedersen_hash([owner, asset, amount, 0, 0, protocol, nonce]);
    assert(computed == commitment, "Invalid commitment");

    // Constraint 2: Amount is positive
    assert(amount as u64 > 0, "Amount must be positive");

    // Constraint 3: Debt fields are zero for deposit
    // (debt = 0, debtAsset = 0 are hardcoded above)
}
```

**Circuit Summary:**

| Property | Value |
|---|---|
| Private inputs | `owner`, `nonce` |
| Public inputs | `commitment`, `amount`, `asset`, `protocol` |
| Constraints | Commitment correctness, positive amount, zero debt |
| Estimated gates | ~5,000 |

### 6.3 Borrow Circuit (`borrow.nr`)

The borrow circuit is the most complex. It proves note ownership, Merkle membership, correct state transition, and health factor validity.

```noir
// borrow.nr

use dep::std::hash::pedersen_hash;
use dep::std::merkle::compute_merkle_root;

fn main(
    // === Private Inputs ===
    secret_key: Field,
    owner: Field,
    asset: Field,
    amount: Field,               // Current collateral amount
    debt: Field,                 // Current debt
    debt_asset: Field,
    protocol: Field,
    nonce: Field,
    merkle_path: [Field; 20],    // Merkle proof siblings
    merkle_index: Field,         // Leaf index in tree
    new_nonce: Field,            // Nonce for new note

    // === Public Inputs ===
    merkle_root: pub Field,
    nullifier: pub Field,
    new_commitment: pub Field,
    borrow_amount: pub Field,
    recipient: pub Field,
    oracle_price_collateral: pub Field,   // Scaled by 10^18
    oracle_price_debt: pub Field,         // Scaled by 10^18
    liquidation_threshold: pub Field,     // Scaled by 10^18 (e.g., 0.825e18)
    relayer_address: pub Field,
    relayer_fee: pub Field,
    max_relayer_fee: pub Field
) {
    // --- 1. Prove ownership ---
    let computed_owner = pedersen_hash([secret_key]);
    assert(computed_owner == owner, "Not the owner");

    // --- 2. Compute old commitment ---
    let old_commitment = pedersen_hash([
        owner, asset, amount, debt, debt_asset, protocol, nonce
    ]);

    // --- 3. Prove Merkle membership ---
    let computed_root = compute_merkle_root(old_commitment, merkle_index, merkle_path);
    assert(computed_root == merkle_root, "Invalid Merkle proof");

    // --- 4. Verify nullifier ---
    let action_nonce: Field = 1; // BORROW action
    let computed_nullifier = pedersen_hash([secret_key, old_commitment, action_nonce]);
    assert(computed_nullifier == nullifier, "Invalid nullifier");

    // --- 5. Compute new note state ---
    let new_debt = debt + borrow_amount;
    let new_amount = amount - relayer_fee;  // Fee deducted from collateral

    // --- 6. Verify new commitment ---
    let computed_new = pedersen_hash([
        owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce
    ]);
    assert(computed_new == new_commitment, "Invalid new commitment");

    // --- 7. Health factor check ---
    // HF = (collateral * price_c * LT) / (debt * price_d) >= 1.0
    // Rearranged to avoid division:
    // collateral * price_c * LT >= debt * price_d
    let collateral_value = new_amount * oracle_price_collateral;
    let threshold_value = collateral_value * liquidation_threshold;
    let debt_value = new_debt * oracle_price_debt * 1000000000000000000; // Scale factor

    assert(threshold_value >= debt_value, "Health factor too low");

    // --- 8. Relayer fee bounds ---
    assert(relayer_fee <= max_relayer_fee, "Relayer fee exceeds max");

    // --- 9. Borrow amount positive ---
    assert(borrow_amount as u64 > 0, "Borrow amount must be positive");
}
```

**Circuit Summary:**

| Property | Value |
|---|---|
| Private inputs | `secret_key`, `owner`, `asset`, `amount`, `debt`, `debt_asset`, `protocol`, `nonce`, `merkle_path`, `merkle_index`, `new_nonce` |
| Public inputs | `merkle_root`, `nullifier`, `new_commitment`, `borrow_amount`, `recipient`, `oracle_price_collateral`, `oracle_price_debt`, `liquidation_threshold`, `relayer_address`, `relayer_fee`, `max_relayer_fee` |
| Key constraints | Ownership, Merkle membership, nullifier correctness, state transition, health factor ≥ 1.0, fee bounds |
| Estimated gates | ~50,000 |

### 6.4 Repay Circuit (`repay.nr`)

```noir
// repay.nr (simplified — follows same structure as borrow.nr)

fn main(
    // Private: secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
    //          merkle_path, merkle_index, new_nonce
    // Public:  merkle_root, nullifier, new_commitment, repay_amount,
    //          relayer_address, relayer_fee, max_relayer_fee
) {
    // 1. Prove ownership (same as borrow)
    // 2. Compute old commitment and prove Merkle membership (same as borrow)
    // 3. Verify nullifier (action_nonce = 2 for REPAY)
    // 4. New debt = old debt - repay_amount
    //    assert(repay_amount <= debt)  // Cannot overpay
    // 5. New amount = amount - relayer_fee
    // 6. Verify new commitment
    // 7. No health factor check needed (repaying always improves health)
    // 8. Relayer fee bounds
}
```

### 6.5 Withdraw Circuit (`withdraw.nr`)

```noir
// withdraw.nr (simplified)

fn main(
    // Private: secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
    //          merkle_path, merkle_index, new_nonce
    // Public:  merkle_root, nullifier, new_commitment, withdraw_amount, recipient,
    //          oracle_price_collateral, oracle_price_debt, liquidation_threshold,
    //          relayer_address, relayer_fee, max_relayer_fee, is_full_withdrawal
) {
    // 1. Prove ownership
    // 2. Compute old commitment and prove Merkle membership
    // 3. Verify nullifier (action_nonce = 3 for WITHDRAW)
    // 4. New amount = amount - withdraw_amount - relayer_fee
    //    assert(new_amount >= 0)
    // 5. If is_full_withdrawal:
    //      assert(debt == 0)
    //      assert(withdraw_amount == amount - relayer_fee)
    //      new_commitment must be zero (no new note)
    //    Else:
    //      Health factor check (same as borrow)
    //      Verify new commitment with reduced amount
    // 6. Relayer fee bounds
}
```

### 6.6 Liquidation Circuit (`liquidate.nr`)

```noir
// liquidate.nr (simplified)

fn main(
    // Private: note contents (of the position being liquidated),
    //          merkle_path, merkle_index, liquidation_key
    // Public:  merkle_root, nullifier, new_commitment, liquidation_amount,
    //          debt_to_cover, oracle_price_collateral, oracle_price_debt,
    //          liquidation_threshold, liquidation_bonus, close_factor,
    //          liquidator_address
) {
    // 1. Prove note exists in Merkle tree
    // 2. Prove health factor < 1.0 at current oracle prices
    //    (opposite of borrow — must prove UNHEALTHY)
    // 3. Verify debt_to_cover <= debt * close_factor
    // 4. Compute seized collateral:
    //    seized = (debt_to_cover * oracle_price_debt * (1 + liquidation_bonus))
    //             / oracle_price_collateral
    // 5. New note:
    //    new_amount = amount - seized
    //    new_debt = debt - debt_to_cover
    // 6. Verify new commitment
    // 7. Nullifier uses liquidation_key (not the owner's secret key)
}
```

> **TODO:** The liquidation circuit's nullifier derivation using `liquidation_key` instead of `secret_key` is a design decision that needs further review. Alternative: use a verifiable delay function or threshold scheme for liquidation authorization.

### 6.7 Proof Generation (Client-Side)

```typescript
// proof-generator.ts

import { compile, createProof, verifyProof } from '@noir-lang/noir_js';
import { BarretenbergBackend } from '@noir-lang/backend_barretenberg';

interface BorrowProofInput {
  // Private
  secretKey: bigint;
  owner: bigint;
  asset: bigint;
  amount: bigint;
  debt: bigint;
  debtAsset: bigint;
  protocol: bigint;
  nonce: bigint;
  merklePath: bigint[];
  merkleIndex: bigint;
  newNonce: bigint;

  // Public
  merkleRoot: bigint;
  borrowAmount: bigint;
  recipient: bigint;
  oraclePriceCollateral: bigint;
  oraclePriceDebt: bigint;
  liquidationThreshold: bigint;
  relayerAddress: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

async function generateBorrowProof(input: BorrowProofInput): Promise<{
  proof: Uint8Array;
  publicInputs: string[];
}> {
  // 1. Load compiled circuit
  const circuit = await fetch('/circuits/borrow.json').then(r => r.json());

  // 2. Initialize proving backend
  const backend = new BarretenbergBackend(circuit);

  // 3. Compute derived values locally
  const nullifier = pedersenHash([
    input.secretKey,
    computeCommitment(input),
    1n  // BORROW action
  ]);

  const newCommitment = pedersenHash([
    input.owner,
    input.asset,
    input.amount - input.relayerFee,
    input.debt + input.borrowAmount,
    input.debtAsset,
    input.protocol,
    input.newNonce
  ]);

  // 4. Generate proof
  const { proof, publicInputs } = await createProof(backend, {
    ...input,
    nullifier,
    newCommitment,
  });

  return { proof, publicInputs };
}
```

### 6.8 On-Chain Verification

The on-chain verifier is auto-generated by the Noir toolchain. The `ZKVerifier.sol` contract wraps the generated code:

```solidity
function verify(
    uint256 circuitId,
    bytes calldata proof,
    bytes32[] calldata publicInputs
) external view returns (bool) {
    bytes memory vk = verificationKeys[circuitId];
    if (vk.length == 0) revert VerificationKeyNotSet(circuitId);

    // Delegate to the auto-generated Ultraplonk verifier
    // The verifier checks:
    // 1. Proof structure is valid
    // 2. Public inputs match the proof
    // 3. The proof satisfies all circuit constraints
    return _verifyUltraplonk(vk, proof, publicInputs);
}
```

**Gas costs (estimated):**

| Circuit | Verification Gas |
|---|---|
| Deposit | ~250,000 |
| Borrow | ~350,000 |
| Repay | ~300,000 |
| Withdraw | ~350,000 |
| Liquidate | ~400,000 |

> **NOTE:** Monad's parallel execution engine may reduce effective gas costs. These estimates are based on standard EVM execution. Benchmarking on Monad devnet is required.

### 6.9 Circuit Performance

#### Gate Count Analysis

Gate count is the primary metric for circuit complexity and directly correlates with proving time. The Merkle proof verification (20 levels of Poseidon hash_2) dominates non-deposit circuits at ~75-80% of total gates.

| Circuit | Pre-Optimization (est.) | Post-Optimization (est.) | Reduction |
|---|---|---|---|
| deposit | ~1,000 | ~1,000 | — |
| borrow | ~10,300 | ~6,500 | ~37% |
| repay | ~10,200 | ~6,400 | ~37% |
| withdraw | ~10,500 | ~6,700 | ~36% |
| liquidate | ~9,500 | ~6,200 | ~35% |

> **NOTE:** Actual gate counts require `nargo compile`. Estimates are based on Poseidon hash gate costs (~250 gates per hash_2 invocation) and constraint analysis.

#### Optimization Techniques Applied

1. **Branchless Merkle swap** (`circuits/lib/src/lib.nr`): Replaced `if/else` branching in `compute_merkle_root()` with a conditional swap pattern using field arithmetic. In ZK circuits, `if/else` on runtime-dependent conditions compiles to both branches with a selector, doubling hash gates. The branchless swap reduces Merkle path verification from ~40 Poseidon hashes to 20.

   ```
   // Before: 2 × hash_2 per level (both branches compiled)
   if bit == 0 { hash_2([current, sibling]) } else { hash_2([sibling, current]) }

   // After: 1 × hash_2 per level (branchless swap)
   let left  = current + bit * (sibling - current);
   let right = sibling + bit * (current - sibling);
   hash_2([left, right])
   ```

2. **Redundant `owner` removal** (borrow, repay, withdraw): Removed the `owner` private input parameter. Previously, circuits took `owner` as a private input and asserted `compute_owner(secret_key) == owner`. Now, `owner` is derived inline from `secret_key`, eliminating 1 private witness field and 1 equality constraint per circuit.

#### Proving Time Estimates

Client-side proving is the primary UX bottleneck. Estimates by device class:

| Circuit | Desktop (M1/Ryzen 7) | Mobile (A15/SD 8 Gen 2) | Low-end Mobile |
|---|---|---|---|
| deposit | ~2s | ~3s | ~5s |
| borrow | ~5s | ~8s | ~15s |
| repay | ~4s | ~6s | ~12s |
| withdraw | ~5.5s | ~9s | ~16s |
| liquidate | ~6s | ~10s | ~18s |

> Proving time scales roughly linearly with gate count. Browser WASM proving adds ~30-50% overhead vs native. These estimates use the optimized circuits with Noir WASM prover.

#### Profiling Tooling

Gate counts can be profiled using:

```bash
# Profile all circuits and enforce CI thresholds
bash scripts/check-circuit-gates.sh --enforce-limits

# Run circuit tests only
bash scripts/check-circuit-gates.sh --test-only
```

The CI pipeline (`circuit-tests` job) automatically runs circuit tests and enforces gate count limits on every PR.

### 6.10 Gas Cost Analysis

Full-operation gas costs measured on Anvil with real UUPS-proxied contracts (PrivacyVaultUpgradeable + PositionManagerUpgradeable with Poseidon BN254 Merkle tree).

#### Per-Operation Gas Table

| Operation | Gas Used (Anvil) | Threshold | Notes |
|---|---|---|---|
| Deposit (cold) | 3,065,447 | 5M | First deposit: cold SSTORE for Merkle tree initialization |
| Deposit (warm) | 2,556,007 | 4M | Subsequent deposits: warm SSTORE |
| Borrow | 2,611,321 | 5M | markNullified + insertLeaf + adapter borrow |
| Repay | 2,630,309 | 5M | markNullified + insertLeaf + ERC20 transfer + adapter repay |
| Withdraw (partial) | 2,611,878 | 5M | markNullified + insertLeaf + adapter withdraw |
| Withdraw (full) | ~100K | 5M | markNullified only (no new leaf when newCommitment == 0) |
| Liquidate | 2,611,327 | 5M | markNullified + insertLeaf + adapter liquidate |

#### Gas Breakdown by Component

| Component | Gas Cost | % of Full Operation |
|---|---|---|
| Poseidon Merkle insertLeaf (20 levels) | ~2.84M | ~85-90% |
| UUPS proxy DELEGATECALL overhead | ~5-10K | ~0.3% |
| ZKVerifier.verify() (mock) | ~3-5K | ~0.2% |
| ERC20 safeTransferFrom | ~30-50K | ~1-2% |
| Nullifier marking (cold SSTORE) | ~22K | ~0.7% |
| Event emissions (3-4 events) | ~5-10K | ~0.3% |

> **Key insight:** Poseidon Merkle tree insertion dominates gas costs at ~85-90% of each operation. The 20-level Merkle tree requires 20 Poseidon hash invocations at ~40K gas each through the inline assembly implementation.

#### Monad Network Comparison

Gas benchmarks measured on Monad testnet (chain_id=10143). All operations are well under the 10M gas threshold.

| Operation | Anvil Gas | Monad Gas | Delta | % Increase |
|---|---|---|---|---|
| Deposit (cold) | 3,065,447 | 4,496,709 | +1,431,262 | +46.7% |
| Deposit (warm) | 2,556,007 | 4,479,771 | +1,923,764 | +75.3% |
| Borrow | 2,611,321 | 4,534,626 | +1,923,305 | +73.7% |
| Repay | 2,630,309 | 4,514,017 | +1,883,708 | +71.6% |
| Withdraw | 2,611,878 | 4,518,483 | +1,906,605 | +73.0% |
| Liquidate | 2,611,327 | 4,537,956 | +1,926,629 | +73.8% |

| Metric | Anvil (EVM) | Monad Testnet |
|---|---|---|
| Block gas limit | 30M | 400M+ |
| Max operation gas | 3,065,447 | 4,537,956 |
| Avg overhead vs Anvil | — | ~69% higher |
| Tx throughput | Sequential | Parallel execution engine |

> **Key insight:** Monad gas costs are ~47-76% higher than Anvil, likely due to different EVM opcode pricing for Poseidon's heavy field arithmetic (MUL, ADDMOD over BN254). The cold deposit shows the smallest overhead (+46.7%) because cold SSTORE costs are proportionally similar, while warm operations show a consistent ~73% overhead dominated by Poseidon computation repricing. Despite the increase, all operations remain well within the 10M gas budget, and Monad's 400M+ block gas limit can accommodate 80+ concurrent privacy operations per block.

#### Regression Detection

Gas benchmarks are tracked via `forge snapshot`:
- **CI check**: `forge snapshot --match-contract GasBenchmark --check --tolerance 5` runs on every PR
- **Baseline**: `contracts/.gas-snapshot` stores per-test gas baselines
- **Anvil JSON**: `tests/performance/gas_results.json` stores structured per-operation data
- **Report script**: `./scripts/gas-report.sh --full` runs all benchmarks with comparison tables

---

## 7. Off-chain Infrastructure

### 7.1 Relayer Service

#### Overview

The Relayer is a Python service built with FastAPI that submits transactions on behalf of users, paying gas costs and collecting fees in deposited tokens. This prevents users from needing to fund a new wallet with gas tokens, which would compromise privacy.

#### Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                     RELAYER SERVICE                             │
│                                                                │
│  ┌──────────────┐     ┌──────────────┐     ┌───────────────┐  │
│  │  REST API     │────►│  Tx Builder   │────►│  Tx Submitter │  │
│  │  (FastAPI)    │     │  (web3.py)    │     │  (nonce mgmt) │  │
│  └──────────────┘     └──────────────┘     └───────┬───────┘  │
│                                                     │          │
│  ┌──────────────┐     ┌──────────────┐             │          │
│  │  Fee Oracle   │     │ Queue(Celery) │◄────────────┘          │
│  │  (gas prices) │     │  (Redis)      │                        │
│  └──────────────┘     └──────────────┘                        │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

#### Configuration

```typescript
// NOTE: Relayer is now implemented in Python (FastAPI). This TypeScript interface is retained for reference.
// relayer-config.ts
interface RelayerConfig {
  // Network
  rpcUrl: string;              // Monad RPC endpoint
  chainId: number;             // Monad chain ID
  vaultAddress: string;        // PrivacyVault contract address
  relayerContractAddress: string;

  // Wallet
  privateKey: string;          // Relayer's private key (env variable)

  // Fees
  feeMultiplier: number;       // e.g., 1.1 = 10% markup over gas cost
  minFeeUsd: number;           // Minimum fee in USD equivalent
  maxPendingTxs: number;       // Max unconfirmed transactions

  // Rate limiting
  rateLimit: {
    windowMs: number;          // Rate limit window
    maxRequests: number;       // Max requests per window per IP
  };

  // Health
  minBalance: bigint;          // Alert if relayer balance drops below this
}
```

#### API Endpoints

| Method | Path | Description | Auth |
|---|---|---|---|
| POST | `/relay` | Submit a proof for on-chain relay | Rate-limited |
| GET | `/status/:txHash` | Check status of a relayed transaction | Public |
| GET | `/fee-estimate` | Get current fee estimate for an operation | Public |
| GET | `/health` | Service health check | Public |

#### Relay Request Format

```typescript
// NOTE: Relayer is now implemented in Python (FastAPI). This TypeScript interface is retained for reference.
// POST /relay
interface RelayRequest {
  operationType: 'borrow' | 'repay' | 'withdraw' | 'liquidate';
  proof: string;           // Hex-encoded proof bytes
  publicInputs: string[];  // Hex-encoded public inputs
  relayerFee: string;      // Fee offered (in token units)
}

interface RelayResponse {
  txHash: string;
  status: 'pending' | 'submitted' | 'confirmed' | 'failed';
  estimatedConfirmation: number;  // Block number
}
```

#### Security Measures

1. **Proof pre-validation:** The Relayer runs a local proof verification before submitting on-chain, avoiding wasted gas on invalid proofs.
2. **Fee validation:** The Relayer checks that the offered fee covers gas costs + markup before accepting the request.
3. **Rate limiting:** Per-IP rate limiting prevents spam (default: 10 requests/minute).
4. **Nonce management:** The Relayer uses a nonce queue (Redis-backed) to prevent nonce collisions when processing concurrent requests.
5. **No data logging:** The Relayer does NOT log proof contents, public inputs, or IP addresses beyond rate-limit tracking. Logs contain only transaction hashes and status.
6. **TLS enforcement:** All API endpoints require HTTPS.

> **WARNING:** The Relayer is a centralized service. If it goes offline, users must self-relay transactions. A decentralized relayer network is planned for a future version. See section 8 for censorship resistance analysis.

---

### 7.2 Indexer Service

#### Overview

The Indexer watches on-chain events emitted by `PrivacyVault` and `PositionManager`, reconstructs the Merkle tree state, and serves it to clients via a GraphQL API. Clients need the current Merkle tree to generate ZK proofs (specifically, to compute Merkle paths for their notes).

#### Event Subscription

The Indexer subscribes to the following events:

| Contract | Event | Data Extracted |
|---|---|---|
| `PositionManager` | `LeafInserted(commitment, index, newRoot)` | Commitment value, leaf index, new root |
| `PositionManager` | `NullifierMarked(nullifier)` | Nullifier value |
| `PrivacyVault` | `Deposit(commitment, amount, asset, protocolId)` | Deposit metadata |
| `PrivacyVault` | `Borrow(nullifier, newCommitment, borrowAmount, recipient)` | Borrow metadata |
| `PrivacyVault` | `Repay(nullifier, newCommitment, repayAmount)` | Repay metadata |
| `PrivacyVault` | `Withdrawal(nullifier, newCommitment, withdrawAmount, recipient)` | Withdrawal metadata |
| `PrivacyVault` | `Liquidation(nullifier, newCommitment, ...)` | Liquidation metadata |

#### Data Schema

```typescript
// NOTE: Indexer is now implemented in Python (FastAPI). This TypeScript interface is retained for reference.
// indexer-schema.ts

interface MerkleTreeState {
  root: string;               // Current Merkle root
  nextLeafIndex: number;      // Next available index
  leaves: string[];           // All commitments (ordered by index)
  depth: number;              // Tree depth (20)
}

interface NoteEvent {
  type: 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'liquidate';
  commitment: string;         // New commitment (if any)
  nullifier: string | null;   // Nullifier (if consuming a note)
  blockNumber: number;
  txHash: string;
  timestamp: number;
}

interface IndexerState {
  lastProcessedBlock: number;
  merkleTree: MerkleTreeState;
  nullifiers: Set<string>;    // All used nullifiers
  events: NoteEvent[];        // All events (for client sync)
}
```

#### GraphQL Schema

```graphql
type Query {
  """Current Merkle tree state"""
  merkleTree: MerkleTree!

  """Get Merkle path for a specific leaf index"""
  merklePath(leafIndex: Int!): MerklePath!

  """Check if a nullifier has been used"""
  isNullified(nullifier: String!): Boolean!

  """Get events since a specific block"""
  events(sinceBlock: Int!, limit: Int): [NoteEvent!]!

  """Get the current root and recent roots"""
  roots(count: Int): [String!]!
}

type MerkleTree {
  root: String!
  nextLeafIndex: Int!
  depth: Int!
}

type MerklePath {
  siblings: [String!]!
  index: Int!
  root: String!
}

type NoteEvent {
  type: String!
  commitment: String
  nullifier: String
  blockNumber: Int!
  txHash: String!
  timestamp: Int!
}
```

#### Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                      INDEXER SERVICE                            │
│                                                                │
│  ┌──────────────┐     ┌──────────────────┐                    │
│  │  Event        │────►│  Merkle Tree      │                    │
│  │  Listener     │     │  Reconstructor    │                    │
│  │  (web3.py)    │     │  (in-memory)      │                    │
│  └──────────────┘     └────────┬─────────┘                    │
│                                │                               │
│  ┌──────────────┐     ┌────────▼─────────┐                    │
│  │  GraphQL API  │◄────│  State Store      │                    │
│  │  (Strawberry) │     │  (PostgreSQL)     │                    │
│  └──────────────┘     └──────────────────┘                    │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

#### Security Considerations

- The Indexer serves **only public data** (commitments, nullifiers, Merkle paths). It cannot deanonymize users.
- Multiple Indexer instances can be run by different parties for redundancy and censorship resistance.
- Clients should verify that the Indexer-provided Merkle root matches an on-chain root before using it in proofs.

---

### 7.3 Liquidation Bot

#### Overview

The Liquidation Bot monitors position health and triggers liquidations when positions become undercollateralized. This is critical for protocol solvency. The bot must operate within the privacy model.

#### Monitoring Logic

```
┌─────────────────────────────────────────────────────────────┐
│                    LIQUIDATION BOT                           │
│                                                             │
│  ┌────────────┐                                             │
│  │ Price Feed  │──► Oracle prices (Chainlink / protocol)    │
│  └────────────┘                                             │
│        │                                                    │
│        ▼                                                    │
│  ┌────────────────────────┐                                 │
│  │ Position Monitor        │                                 │
│  │ (decrypts position      │                                 │
│  │  metadata using         │                                 │
│  │  liquidation key)       │                                 │
│  └───────────┬────────────┘                                 │
│              │                                              │
│              ▼                                              │
│  ┌────────────────────────┐      ┌────────────────────────┐│
│  │ Health Factor Calculator│─────►│ Proof Generator         ││
│  │ HF = (C * P_c * LT)   │      │ (Noir WASM / nargo)    ││
│  │      / (D * P_d)       │      └───────────┬────────────┘│
│  └────────────────────────┘                  │             │
│                                              ▼             │
│                                 ┌────────────────────────┐ │
│                                 │ Transaction Submitter   │ │
│                                 │ (submits liquidation tx)│ │
│                                 └────────────────────────┘ │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

#### Trigger Conditions

A liquidation is triggered when:

```
healthFactor = (collateralAmount * oraclePriceCollateral * liquidationThreshold)
             / (debtAmount * oraclePriceDebt)

if healthFactor < 1.0:
    trigger liquidation
```

#### Bot Configuration

```typescript
// NOTE: Liquidation Bot is now implemented in Python (FastAPI). This TypeScript interface is retained for reference.
// liquidation-bot-config.ts
interface LiquidationBotConfig {
  rpcUrl: string;
  chainId: number;
  vaultAddress: string;
  positionManagerAddress: string;

  // Liquidation key for decrypting position metadata
  liquidationPrivateKey: string;

  // Oracle configuration
  oracles: {
    [asset: string]: {
      address: string;
      decimals: number;
    };
  };

  // Execution parameters
  healthFactorThreshold: number;     // e.g., 1.0
  gasMultiplier: number;             // e.g., 1.2 (20% gas buffer)
  pollingIntervalMs: number;         // e.g., 5000 (check every 5 seconds)
  maxConcurrentLiquidations: number; // e.g., 5

  // Profitability
  minProfitUsd: number;              // Only liquidate if profitable
}
```

#### Encrypted Position Data

When a user creates or updates a note, the client encrypts the position metadata:

```typescript
// Position metadata encryption (client-side)
const positionData = {
  asset: '0x...',
  amount: 10000000000000000000n,  // 10 ETH
  debt: 5000000000n,              // 5000 USDC
  debtAsset: '0x...',
  protocol: 0,                    // Morpho
};

// Encrypt with the liquidation public key (embedded in PrivacyVault)
const encrypted = eciesEncrypt(liquidationPublicKey, JSON.stringify(positionData));

// This encrypted blob is emitted in a separate event (not in the commitment)
// Only the liquidation key holder can decrypt it
```

#### Position Data Storage: Hybrid On-chain/Off-chain (TODO-3)

**Decision: Dual-mode approach — full on-chain by default, hash-only opt-in.**

Encrypted position data (~285 bytes ECIES blob) is emitted in events for the liquidation bot to discover positions. Two storage modes are supported:

| Mode | Value | Event | On-chain Cost | Off-chain Requirement |
|------|-------|-------|---------------|----------------------|
| Full on-chain (default) | `encryptedDataMode = 0` | `EncryptedNoteData(commitment, encryptedData)` | ~1.2K gas per blob | None |
| Hash-only | `encryptedDataMode = 1` | `EncryptedNoteDataHash(commitment, keccak256(encryptedData))` | ~200 gas (32-byte hash) | Blob submitted to indexer REST API |

**Gas analysis:** Calldata cost for the ECIES blob (~285 bytes × 16 gas/nonzero byte ≈ 4,560 gas) is <0.2% of total per-transaction gas (dominated by Poseidon Merkle insertion at ~2.84M gas through UUPS proxy). Full on-chain storage is fine for most deployments.

**When to switch to hash-only mode:**
- High-volume production with millions of notes where calldata cost accumulates
- Deployments optimizing for minimum gas per transaction
- Systems with reliable off-chain data availability (indexer + redundant storage)

**Hash verification:** The indexer REST endpoint (`POST /api/v1/encrypted-notes`) accepts off-chain blob submissions and verifies `keccak256(submitted_blob) == on_chain_hash` before storing. This ensures the off-chain data is authentic and hasn't been tampered with.

**Admin control:** The mode is set by the vault owner via `setEncryptedDataMode(uint8 mode)`. Mode 0 is the default. Invalid modes (>1) revert with `InvalidMode()`.

**Backward compatibility:** Mode 0 behavior is identical to the original implementation. The `_emitEncryptedData()` internal helper is used by all 5 operations (deposit, borrow, repay, withdraw, liquidate), ensuring consistent behavior across the protocol.

---

## 8. Security Considerations

### 8.1 Privacy Guarantees

| Guarantee | Level | Notes |
|---|---|---|
| Deposit privacy | **Partial** | Depositor address and amount are visible. Use fixed denominations and wait before next operation. |
| Borrow privacy | **Strong** | Borrower identity, collateral amount, and loan size are hidden. Only borrow amount and recipient are visible. |
| Position linkability | **Strong** | No on-chain link between deposit and subsequent operations. Nullifiers are unlinkable to commitments without the secret key. |
| Withdrawal privacy | **Strong** | Withdrawal recipient is visible but unlinkable to the depositor. |
| Cross-operation linkability | **Strong** | Operations on the same note produce different nullifiers (per action nonce). No on-chain correlation. |

### 8.2 Privacy Limitations

> **WARNING:** Users should be aware of these limitations.

1. **Deposit-side leakage:** The initial deposit reveals the depositor's address and amount. Mitigations:
   - Use fixed denominations (1 ETH, 10 ETH, 100 ETH)
   - Wait a random time before performing further operations
   - Deposit from a fresh wallet (funded via bridge or CEX)

2. **Anonymity set size:** Privacy is proportional to the number of active notes. With few users, timing analysis can narrow the anonymity set. A minimum of ~100 active notes is recommended before the system provides meaningful privacy.

3. **Amount correlation:** If a user deposits 7.3 ETH and later withdraws 7.3 ETH, timing + amount correlation can link the operations. Fixed denominations mitigate this.

4. **Oracle price timing:** ZK proofs reference specific oracle prices. If only one position has a specific health factor at a given price, an adversary could identify it. Mitigation: allow a price tolerance window.

5. **Relayer trust:** The Relayer sees the user's IP address and proof data. While the proof itself is zero-knowledge, the Relayer could correlate IPs with on-chain transactions. Mitigations:
   - Use Tor or a VPN when connecting to the Relayer
   - Self-relay from a fresh wallet
   - Decentralized relayer network (future)

6. **Encrypted position data leakage:** The liquidation bot can see all position data (decrypted). A compromised liquidation key reveals all positions. Mitigation: threshold decryption (N-of-M).

### 8.3 Attack Vectors and Mitigations

| Attack | Description | Mitigation |
|---|---|---|
| **Double-spend** | Attempting to use the same note twice | Nullifier set; each note can only be nullified once |
| **Fake proof** | Submitting an invalid ZK proof | On-chain Ultraplonk verifier; computationally infeasible to forge |
| **Merkle manipulation** | Inserting false commitments | Only PrivacyVault can call `insertLeaf`; insertion is append-only |
| **Front-running** | Relayer front-runs user's transaction | Proof is bound to specific `relayerAddress`; front-runner cannot redirect fees |
| **Griefing (relayer)** | Flooding the Relayer with invalid proofs | Pre-verification before on-chain submission; rate limiting |
| **Oracle manipulation** | Flash loan attack to manipulate oracle price | Use TWAP oracles; on-chain price tolerance check vs proof price |
| **Root staling** | Proof generated against an old root becomes invalid | Root history buffer (last 100 roots accepted) |
| **Denial of service** | Filling the Merkle tree to prevent new deposits | Tree supports 1M+ leaves; governance can deploy new tree if needed |
| **Relayer censorship** | Relayer refuses to submit user's transaction | Users can self-relay; multiple relayers can be authorized |
| **Key extraction** | Extracting user's secret key from proof | ZK proofs are zero-knowledge; secret key is never revealed |

### 8.4 Trusted Setup

**Noir's Ultraplonk/Honk proving system does NOT require a circuit-specific trusted setup.** It uses a universal Structured Reference String (SRS) that is:
- Generated once for all circuits
- Publicly verifiable
- Based on the Aztec Ignition ceremony (100,000+ participants)

This means:
- No per-circuit ceremony is needed
- Adding new circuits does not require a new trusted setup
- The security assumption is that at least one participant in the Aztec Ignition ceremony was honest

### 8.5 Audit Checklist

Pre-launch audit should cover:

- [ ] **Smart Contracts**
  - [ ] Reentrancy in PrivacyVault (especially during adapter calls)
  - [ ] Integer overflow in PositionManager Merkle tree operations
  - [ ] Access control on all admin functions
  - [ ] Correctness of Merkle root history rotation
  - [ ] Nullifier uniqueness enforcement
  - [ ] Adapter call failure handling (what happens if Morpho call reverts?)
  - [ ] Fee accounting accuracy
  - [ ] Pause mechanism completeness
  - [ ] Upgrade safety (if using proxy pattern)

- [ ] **ZK Circuits**
  - [ ] Soundness: Can a malicious prover create a valid proof for a false statement?
  - [ ] Completeness: Can an honest prover always create a valid proof?
  - [ ] Constraint sufficiency: Are all necessary checks enforced?
  - [ ] Fixed-point arithmetic correctness (overflow, rounding)
  - [ ] Nullifier derivation uniqueness
  - [ ] Commitment binding (can two different notes have the same commitment?)
  - [ ] Oracle price input validation

- [ ] **Off-chain Infrastructure**
  - [ ] Relayer: Cannot steal user funds
  - [ ] Relayer: Cannot deny service (users can self-relay)
  - [ ] Indexer: Cannot serve incorrect Merkle state (client verifies root)
  - [ ] Liquidation bot: Cannot trigger invalid liquidations (ZK proof required)
  - [ ] Liquidation bot: Key management security

---

## 9. Integration Guide

### 9.1 Overview

The ZK Privacy Middleware supports multiple lending protocols via a standard adapter interface. To integrate a new protocol, implement the `ILendingAdapter` interface and register it with the `PrivacyVault`.

### 9.2 ILendingAdapter Interface

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ILendingAdapter
 * @notice Standard interface for integrating lending protocols with the Privacy Vault.
 * @dev Each adapter translates generic operations to protocol-specific calls.
 *      The adapter is called by PrivacyVault and operates on pooled vault funds.
 */
interface ILendingAdapter {
    /**
     * @notice Supply collateral to the lending protocol
     * @param asset The collateral token address
     * @param amount The amount to supply
     * @return success Whether the supply was successful
     */
    function supply(address asset, uint256 amount) external returns (bool success);

    /**
     * @notice Borrow tokens from the lending protocol
     * @param asset The token to borrow
     * @param amount The amount to borrow
     * @param recipient The address to receive borrowed tokens
     * @return success Whether the borrow was successful
     */
    function borrow(
        address asset,
        uint256 amount,
        address recipient
    ) external returns (bool success);

    /**
     * @notice Repay borrowed tokens to the lending protocol
     * @param asset The borrowed token address
     * @param amount The amount to repay
     * @return success Whether the repayment was successful
     */
    function repay(address asset, uint256 amount) external returns (bool success);

    /**
     * @notice Withdraw collateral from the lending protocol
     * @param asset The collateral token address
     * @param amount The amount to withdraw
     * @param recipient The address to receive withdrawn tokens
     * @return success Whether the withdrawal was successful
     */
    function withdraw(
        address asset,
        uint256 amount,
        address recipient
    ) external returns (bool success);

    /**
     * @notice Execute a liquidation on the lending protocol
     * @param collateralAsset The collateral to seize
     * @param debtAsset The debt to cover
     * @param debtToCover The amount of debt to repay
     * @param liquidator The address receiving seized collateral (after bonus)
     * @return seizedAmount The amount of collateral seized
     */
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtToCover,
        address liquidator
    ) external returns (uint256 seizedAmount);

    /**
     * @notice Get the current oracle price for an asset
     * @param asset The token address
     * @return price The price scaled by 10^18
     */
    function getOraclePrice(address asset) external view returns (uint256 price);

    /**
     * @notice Get the liquidation threshold for a collateral asset
     * @param asset The collateral token address
     * @return threshold The liquidation threshold scaled by 10^18
     */
    function getLiquidationThreshold(address asset) external view returns (uint256 threshold);

    /**
     * @notice Get the liquidation bonus (incentive) for a collateral asset
     * @param asset The collateral token address
     * @return bonus The liquidation bonus scaled by 10^18 (e.g., 1.05e18 = 5%)
     */
    function getLiquidationBonus(address asset) external view returns (uint256 bonus);

    /**
     * @notice Get the close factor (max % of debt liquidatable at once)
     * @return factor The close factor scaled by 10^18
     */
    function getCloseFactor() external view returns (uint256 factor);

    /**
     * @notice Get the protocol name
     * @return name The protocol name
     */
    function protocolName() external view returns (string memory name);
}
```

### 9.3 Step-by-Step Integration: Morpho V2

Below is a complete example of integrating Morpho V2.

#### Step 1: Create the Adapter Contract

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ILendingAdapter} from "../interfaces/ILendingAdapter.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

// Morpho V2 interfaces (simplified)
interface IMorpho {
    function supply(
        address market,
        uint256 amount,
        address onBehalf,
        bytes calldata data
    ) external returns (uint256 supplied);

    function borrow(
        address market,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external returns (uint256 borrowed);

    function repay(
        address market,
        uint256 amount,
        address onBehalf,
        bytes calldata data
    ) external returns (uint256 repaid);

    function withdraw(
        address market,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external returns (uint256 withdrawn);

    function liquidate(
        address borrower,
        address market,
        uint256 debtToCover,
        address collateralMarket
    ) external returns (uint256 seized, uint256 repaid);
}

interface IMorphoOracle {
    function price() external view returns (uint256);
}

contract MorphoAdapter is ILendingAdapter {
    using SafeERC20 for IERC20;

    IMorpho public immutable morpho;
    address public immutable vault;  // PrivacyVault address

    /// @notice Maps asset address to Morpho market ID
    mapping(address => address) public assetToMarket;

    /// @notice Maps asset to its Morpho oracle
    mapping(address => address) public assetToOracle;

    /// @notice Maps asset to its liquidation threshold
    mapping(address => uint256) public liquidationThresholds;

    /// @notice Maps asset to its liquidation bonus
    mapping(address => uint256) public liquidationBonuses;

    /// @notice Close factor (Morpho V2 default)
    uint256 public constant CLOSE_FACTOR = 0.5e18;  // 50%

    modifier onlyVault() {
        require(msg.sender == vault, "Only vault");
        _;
    }

    constructor(address _morpho, address _vault) {
        morpho = IMorpho(_morpho);
        vault = _vault;
    }

    function supply(address asset, uint256 amount) external onlyVault returns (bool) {
        address market = assetToMarket[asset];
        require(market != address(0), "Market not configured");

        IERC20(asset).safeApprove(address(morpho), amount);
        morpho.supply(market, amount, address(this), "");
        return true;
    }

    function borrow(
        address asset,
        uint256 amount,
        address recipient
    ) external onlyVault returns (bool) {
        address market = assetToMarket[asset];
        require(market != address(0), "Market not configured");

        morpho.borrow(market, amount, address(this), recipient);
        return true;
    }

    function repay(address asset, uint256 amount) external onlyVault returns (bool) {
        address market = assetToMarket[asset];
        require(market != address(0), "Market not configured");

        IERC20(asset).safeApprove(address(morpho), amount);
        morpho.repay(market, amount, address(this), "");
        return true;
    }

    function withdraw(
        address asset,
        uint256 amount,
        address recipient
    ) external onlyVault returns (bool) {
        address market = assetToMarket[asset];
        require(market != address(0), "Market not configured");

        morpho.withdraw(market, amount, address(this), recipient);
        return true;
    }

    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtToCover,
        address liquidator
    ) external onlyVault returns (uint256 seizedAmount) {
        address debtMarket = assetToMarket[debtAsset];
        address collateralMarket = assetToMarket[collateralAsset];

        IERC20(debtAsset).safeApprove(address(morpho), debtToCover);

        (seizedAmount, ) = morpho.liquidate(
            address(this),      // The vault is the "borrower" from Morpho's perspective
            debtMarket,
            debtToCover,
            collateralMarket
        );

        // Transfer seized collateral (minus bonus) and bonus to liquidator
        IERC20(collateralAsset).safeTransfer(liquidator, seizedAmount);
    }

    function getOraclePrice(address asset) external view returns (uint256) {
        address oracle = assetToOracle[asset];
        require(oracle != address(0), "Oracle not configured");
        return IMorphoOracle(oracle).price();
    }

    function getLiquidationThreshold(address asset) external view returns (uint256) {
        return liquidationThresholds[asset];
    }

    function getLiquidationBonus(address asset) external view returns (uint256) {
        return liquidationBonuses[asset];
    }

    function getCloseFactor() external pure returns (uint256) {
        return CLOSE_FACTOR;
    }

    function protocolName() external pure returns (string memory) {
        return "Morpho V2";
    }
}
```

#### Step 2: Deploy and Register

```typescript
// deploy-morpho-adapter.ts

import { createWalletClient, http } from 'viem';
import { monad } from './chains';  // Custom chain definition
import { privateKeyToAccount } from 'viem/accounts';

async function deployAndRegister() {
  const account = privateKeyToAccount(process.env.DEPLOYER_KEY as `0x${string}`);
  const client = createWalletClient({
    account,
    chain: monad,
    transport: http(process.env.MONAD_RPC_URL),
  });

  // 1. Deploy the adapter
  const adapterAddress = await deployContract(client, 'MorphoAdapter', [
    MORPHO_ADDRESS,       // Morpho V2 deployment on Monad
    PRIVACY_VAULT_ADDRESS // PrivacyVault deployment
  ]);

  // 2. Configure markets (admin call on adapter)
  await configureMarkets(client, adapterAddress);

  // 3. Register with PrivacyVault
  const MORPHO_PROTOCOL_ID = 0;
  await client.writeContract({
    address: PRIVACY_VAULT_ADDRESS,
    abi: privacyVaultAbi,
    functionName: 'registerAdapter',
    args: [MORPHO_PROTOCOL_ID, adapterAddress],
  });

  console.log(`Morpho adapter registered at ${adapterAddress} with protocol ID ${MORPHO_PROTOCOL_ID}`);
}
```

#### Step 3: Configure Circuit Parameters

Update the ZK circuits' public constants to include Morpho-specific parameters:

```toml
# Prover.toml (Noir config for borrow circuit)
# These become available as compile-time constants

[morpho]
protocol_id = 0
# Liquidation thresholds are fetched at runtime via oracle
```

#### Step 4: Add to Indexer

Update the Indexer's event subscription to filter for the new protocol:

```typescript
// NOTE: Indexer is now implemented in Python (FastAPI). This TypeScript snippet is retained for reference.
// indexer/protocols.ts
export const PROTOCOL_CONFIGS = {
  0: {
    name: 'Morpho V2',
    adapterAddress: '0x...',
    // Additional protocol-specific event filters if needed
  },
  1: {
    name: 'Curvance',
    adapterAddress: '0x...',
  },
};
```

#### Step 5: Test Integration

```typescript
// test/morpho-integration.test.ts

describe('Morpho Adapter Integration', () => {
  it('should supply collateral through vault', async () => {
    // 1. Approve vault
    await token.approve(vault.address, amount);

    // 2. Generate deposit proof
    const { proof, publicInputs } = await generateDepositProof({
      owner: ownerHash,
      nonce: randomField(),
      commitment: computeCommitment(...),
      amount,
      asset: tokenAddress,
      protocol: 0, // Morpho
    });

    // 3. Deposit
    await vault.deposit(commitment, amount, tokenAddress, 0, proof, publicInputs);

    // 4. Verify collateral is in Morpho
    const morphoBalance = await morpho.supplyBalance(vault.address, market);
    expect(morphoBalance).to.equal(amount);
  });
});
```

### 9.4 Integration Checklist

- [ ] Implement `ILendingAdapter` for the target protocol
- [ ] Deploy adapter contract
- [ ] Configure asset-to-market mappings
- [ ] Configure oracle addresses
- [ ] Register adapter with PrivacyVault (`registerAdapter`)
- [ ] Add protocol to Indexer configuration
- [ ] Add protocol to Liquidation Bot configuration
- [ ] Update client-side protocol selector
- [ ] Write integration tests
- [ ] Audit adapter for reentrancy and edge cases

---

## 10. API Reference

### 10.1 Relayer REST API

#### Base URL

```
https://relayer.privacy-defi.example.com/v1
```

#### `POST /relay`

Submit a ZK proof for on-chain relay.

**Request:**

```json
{
  "operationType": "borrow",
  "proof": "0x1234...abcd",
  "publicInputs": [
    "0x0001...root",
    "0x0002...nullifier",
    "0x0003...newCommitment",
    "0x0004...borrowAmount",
    "0x0005...recipient",
    "0x0006...priceCollateral",
    "0x0007...priceDebt",
    "0x0008...liquidationThreshold",
    "0x0009...relayerAddress",
    "0x000a...relayerFee",
    "0x000b...maxRelayerFee"
  ],
  "relayerFee": "1000000000000000"
}
```

**Response (200):**

```json
{
  "txHash": "0xabcd...1234",
  "status": "submitted",
  "estimatedConfirmation": 12345678
}
```

**Error Responses:**

| Status | Code | Description |
|---|---|---|
| 400 | `INVALID_PROOF` | Proof failed local verification |
| 400 | `INSUFFICIENT_FEE` | Fee offered is below minimum |
| 400 | `INVALID_OPERATION` | Unknown operation type |
| 429 | `RATE_LIMITED` | Too many requests |
| 500 | `SUBMISSION_FAILED` | On-chain transaction failed |
| 503 | `SERVICE_UNAVAILABLE` | Relayer is paused or out of gas |

---

#### `GET /status/:txHash`

Check the status of a relayed transaction.

**Response (200):**

```json
{
  "txHash": "0xabcd...1234",
  "status": "confirmed",
  "blockNumber": 12345678,
  "gasUsed": 350000
}
```

Status values: `pending`, `submitted`, `confirmed`, `failed`

---

#### `GET /fee-estimate`

Get current fee estimates.

**Query Parameters:**

| Param | Type | Description |
|---|---|---|
| `operationType` | string | `borrow`, `repay`, `withdraw`, `liquidate` |

**Response (200):**

```json
{
  "operationType": "borrow",
  "estimatedGas": 350000,
  "gasPriceWei": "25000000000",
  "feeWei": "9625000000000000",
  "feeUsd": "0.48"
}
```

---

#### `GET /health`

**Response (200):**

```json
{
  "status": "healthy",
  "relayerBalance": "10.5",
  "pendingTxs": 3,
  "lastBlock": 12345678,
  "uptime": 864000
}
```

---

### 10.2 Indexer GraphQL API

#### Endpoint

```
https://indexer.privacy-defi.example.com/graphql
```

#### Queries

**Get current Merkle tree state:**

```graphql
query {
  merkleTree {
    root
    nextLeafIndex
    depth
  }
}
```

**Get Merkle path for proof generation:**

```graphql
query GetMerklePath($index: Int!) {
  merklePath(leafIndex: $index) {
    siblings
    index
    root
  }
}
```

**Check nullifier status:**

```graphql
query CheckNullifier($nullifier: String!) {
  isNullified(nullifier: $nullifier)
}
```

**Get recent events (for client sync):**

```graphql
query GetEvents($since: Int!, $limit: Int) {
  events(sinceBlock: $since, limit: $limit) {
    type
    commitment
    nullifier
    blockNumber
    txHash
    timestamp
  }
}
```

**Get recent roots:**

```graphql
query {
  roots(count: 10)
}
```

---

### 10.3 Smart Contract ABIs (Key Functions)

#### PrivacyVault

```json
[
  {
    "name": "deposit",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "name": "commitment", "type": "bytes32" },
      { "name": "amount", "type": "uint256" },
      { "name": "asset", "type": "address" },
      { "name": "protocolId", "type": "uint256" },
      { "name": "proof", "type": "bytes" },
      { "name": "publicInputs", "type": "bytes32[]" }
    ],
    "outputs": []
  },
  {
    "name": "borrow",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "name": "proof", "type": "bytes" },
      { "name": "publicInputs", "type": "bytes32[]" }
    ],
    "outputs": []
  },
  {
    "name": "repay",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "name": "proof", "type": "bytes" },
      { "name": "publicInputs", "type": "bytes32[]" },
      { "name": "repayAmount", "type": "uint256" },
      { "name": "repayAsset", "type": "address" }
    ],
    "outputs": []
  },
  {
    "name": "withdraw",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "name": "proof", "type": "bytes" },
      { "name": "publicInputs", "type": "bytes32[]" }
    ],
    "outputs": []
  },
  {
    "name": "liquidate",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "name": "proof", "type": "bytes" },
      { "name": "publicInputs", "type": "bytes32[]" }
    ],
    "outputs": []
  }
]
```

#### PositionManager

```json
[
  {
    "name": "isKnownRoot",
    "type": "function",
    "stateMutability": "view",
    "inputs": [
      { "name": "root", "type": "bytes32" }
    ],
    "outputs": [
      { "name": "", "type": "bool" }
    ]
  },
  {
    "name": "isNullified",
    "type": "function",
    "stateMutability": "view",
    "inputs": [
      { "name": "nullifier", "type": "bytes32" }
    ],
    "outputs": [
      { "name": "", "type": "bool" }
    ]
  },
  {
    "name": "getRoot",
    "type": "function",
    "stateMutability": "view",
    "inputs": [],
    "outputs": [
      { "name": "", "type": "bytes32" }
    ]
  },
  {
    "name": "getLeafIndex",
    "type": "function",
    "stateMutability": "view",
    "inputs": [],
    "outputs": [
      { "name": "", "type": "uint256" }
    ]
  }
]
```

---

## Appendix A: Glossary

| Term | Definition |
|---|---|
| **Commitment** | A cryptographic hash (Pedersen) of a note's contents. Hides the data while binding the owner to it. |
| **Nullifier** | A unique value derived from a note and its owner's secret key. Publishing it "spends" the note. |
| **Merkle tree** | A binary hash tree storing all note commitments. Enables membership proofs without revealing which leaf. |
| **Health factor** | Ratio of collateral value to debt value, weighted by liquidation threshold. HF < 1.0 means liquidatable. |
| **Relayer** | An off-chain service that submits transactions on behalf of users, paying gas to preserve user privacy. |
| **Anonymity set** | The set of possible senders for a given transaction. Larger set = stronger privacy. |
| **UTXO model** | The note system follows a UTXO-like pattern: notes are created and consumed (nullified), never modified in place. |
| **Ultraplonk** | The proving system used by Noir. Generates and verifies proofs without per-circuit trusted setup. |

## Appendix B: Open Questions / TODOs

| ID | Topic | Question | Status |
|---|---|---|---|
| TODO-1 | Liquidation key | ECIES single keypair MVP, Shamir threshold upgrade path | **Done** |
| TODO-2 | Hash function | Poseidon (BN254, circomlib-compatible) across all 4 layers | **Done** |
| TODO-3 | Position data storage | On-chain events vs. off-chain (IPFS/EthStorage)? | Open |
| TODO-4 | Denomination sets | What fixed denominations per asset? | Open |
| TODO-5 | Gas benchmarks | Foundry + Anvil benchmarks for all 5 ops, Monad env-gated, CI snapshot check | **Done** |
| TODO-6 | Circuit optimization | Profile Noir circuits for gate count reduction | Open |
| TODO-7 | Multi-collateral | Support multiple collateral types per note? | Open |
| TODO-8 | Compliance hooks | View key design for regulatory compliance? | Open |
| TODO-9 | Upgrade strategy | Proxy pattern or immutable deploy? | Open |
| TODO-10 | Cross-chain | Bridge integration for deposits from other chains? | Future |

---

*End of Technical Specification*
