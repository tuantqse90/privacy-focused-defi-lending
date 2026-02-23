# ZK Privacy Middleware — Threat Model

## v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team
**Related:** [Technical Specification](./TECHNICAL_SPEC.md)

---

## Table of Contents

1. [Scope & Methodology](#1-scope--methodology)
2. [System Assets](#2-system-assets)
3. [Adversary Profiles](#3-adversary-profiles)
4. [Trust Boundaries](#4-trust-boundaries)
5. [Attack Surface Analysis](#5-attack-surface-analysis)
6. [Threat Catalogue](#6-threat-catalogue)
7. [Privacy Analysis](#7-privacy-analysis)
8. [Cryptographic Assumptions](#8-cryptographic-assumptions)
9. [Economic Attack Analysis](#9-economic-attack-analysis)
10. [Incident Response Playbook](#10-incident-response-playbook)
11. [Risk Matrix Summary](#11-risk-matrix-summary)

---

## 1. Scope & Methodology

### 1.1 Scope

This threat model covers the entire ZK Privacy Middleware stack:

| Layer | Components In Scope |
|---|---|
| On-chain | PrivacyVault, ZKVerifier, PositionManager, Relayer.sol, LendingAdapters |
| ZK Circuits | deposit.nr, borrow.nr, repay.nr, withdraw.nr, liquidate.nr |
| Off-chain | Relayer Service, Indexer Service, Liquidation Bot |
| Client | Proof generator (WASM), note manager, key storage |
| External dependencies | Monad RPC, Morpho/Curvance protocols, oracle price feeds |

**Out of scope:**
- Monad L1 consensus security (assumed secure)
- Underlying lending protocol bugs (Morpho, Curvance internals)
- Browser/OS-level vulnerabilities on user devices
- Social engineering attacks targeting individual users

### 1.2 Methodology

We use a combination of:
- **STRIDE** (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) for systematic threat identification
- **Attack trees** for complex multi-step scenarios
- **Privacy-specific analysis** using the Anonymity Trilemma framework (anonymity set size, latency, bandwidth)

### 1.3 Severity Ratings

| Severity | Definition |
|---|---|
| **Critical** | Direct loss of user funds or complete privacy break |
| **High** | Partial fund loss, significant privacy degradation, or protocol insolvency |
| **Medium** | Limited privacy leakage, service disruption, or economic inefficiency |
| **Low** | Minor information leakage, UX degradation, or theoretical attack requiring impractical resources |

---

## 2. System Assets

Assets are what adversaries target. Ranked by value:

### 2.1 Primary Assets

| Asset | Description | Value |
|---|---|---|
| **User funds** | ETH, tokens deposited in PrivacyVault and supplied to lending protocols | Direct financial loss |
| **User privacy** | Unlinkability between deposit address and subsequent operations | Core product value |
| **Note secrets** | `secretKey`, `nonce` — whoever holds these controls the funds | Equivalent to private keys |
| **Position data** | Collateral amount, debt amount, health factor | Enables targeted attacks |
| **Protocol solvency** | Aggregate health of all positions in the lending pool | Systemic risk |

### 2.2 Secondary Assets

| Asset | Description | Value |
|---|---|---|
| **Relayer private key** | Controls gas-paying wallet | Financial (gas funds) + DoS |
| **Liquidation key** | Decrypts position metadata for liquidation bot | Privacy (reveals all positions) |
| **Merkle tree integrity** | Correctness of the commitment tree | System integrity |
| **Oracle price accuracy** | Correct price data for health factor computation | Economic correctness |
| **Admin keys** | Owner of PrivacyVault, ZKVerifier, adapters | Full system control |

---

## 3. Adversary Profiles

### 3.1 Adversary Classification

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        ADVERSARY SPECTRUM                               │
│                                                                         │
│  Low Capability              Medium                    High Capability  │
│  ◄──────────────────────────────────────────────────────────────────►   │
│                                                                         │
│  Opportunistic    MEV Searcher    Sophisticated     Nation-State        │
│  User             / Bot           Attacker          Actor               │
│                                                                         │
│  - Public data    - On-chain      - Custom tools    - Unlimited         │
│    only             analysis      - Collude with      resources         │
│  - No custom      - Flash loans     relayer/indexer - Traffic analysis  │
│    tooling        - Tx ordering   - Circuit reverse - Compel relayer    │
│  - No collusion   - MEV infra       engineering       cooperation      │
│                                   - Fund multiple   - Timing attacks    │
│                                     Sybil accounts                      │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Detailed Adversary Profiles

#### A1: Opportunistic Observer

| Attribute | Value |
|---|---|
| Motivation | Curiosity, competitive intelligence |
| Capabilities | Block explorer, public event data, basic on-chain analysis |
| Goal | Link a deposit address to a withdrawal address |
| Resources | Low (public tools only) |

#### A2: MEV Searcher / Liquidation Hunter

| Attribute | Value |
|---|---|
| Motivation | Profit extraction |
| Capabilities | On-chain monitoring, flash loans, transaction ordering (front-running, sandwiching), custom bots |
| Goal | Front-run liquidations, extract value from position knowledge, manipulate oracle prices |
| Resources | Medium (custom infrastructure, capital for flash loans) |

#### A3: Malicious Relayer

| Attribute | Value |
|---|---|
| Motivation | Profit, censorship, surveillance |
| Capabilities | Sees user IP addresses, proof data, request timing. Can delay/drop/reorder transactions. |
| Goal | Correlate users with transactions, selectively censor, extract MEV |
| Resources | Medium (operates relayer infrastructure) |

#### A4: Compromised Liquidation Bot Operator

| Attribute | Value |
|---|---|
| Motivation | Profit, surveillance |
| Capabilities | Holds liquidation decryption key, sees all position metadata |
| Goal | Front-run liquidations with insider knowledge, sell position data, targeted attacks on large positions |
| Resources | Medium-High |

#### A5: Malicious Protocol Admin

| Attribute | Value |
|---|---|
| Motivation | Rug pull, coercion |
| Capabilities | Can upgrade contracts (if proxy), change verification keys, register malicious adapters, pause system |
| Goal | Steal funds, insert backdoor, comply with coercive legal order |
| Resources | High (full admin access) |

#### A6: Sophisticated Attacker / State Actor

| Attribute | Value |
|---|---|
| Motivation | Surveillance, sanctions enforcement, fund seizure |
| Capabilities | Traffic analysis, timing correlation, ISP-level monitoring, legal compulsion of service operators, unlimited computational resources |
| Goal | Deanonymize all users, freeze/seize funds, shut down service |
| Resources | Very High |

#### A7: Malicious User

| Attribute | Value |
|---|---|
| Motivation | Steal funds, exploit protocol |
| Capabilities | Crafts invalid proofs, manipulates inputs, exploits contract bugs |
| Goal | Double-spend notes, borrow without collateral, avoid liquidation, drain protocol funds |
| Resources | Medium (smart contract / ZK expertise) |

---

## 4. Trust Boundaries

```
┌──── TRUSTLESS (verified on-chain or by ZK proof) ────────────────────┐
│                                                                       │
│  ┌─────────────┐   ┌──────────────┐   ┌───────────────────────────┐  │
│  │ ZK Proofs    │   │ Smart        │   │ Merkle Tree               │  │
│  │ (soundness)  │   │ Contracts    │   │ (append-only, on-chain)   │  │
│  └─────────────┘   └──────────────┘   └───────────────────────────┘  │
│                                                                       │
├──── TRUST-MINIMIZED (verifiable, replaceable) ───────────────────────┤
│                                                                       │
│  ┌─────────────┐   ┌──────────────┐                                  │
│  │ Indexer      │   │ Oracle Price │                                  │
│  │ (client      │   │ Feeds        │                                  │
│  │  verifies    │   │ (on-chain    │                                  │
│  │  root)       │   │  source)     │                                  │
│  └─────────────┘   └──────────────┘                                  │
│                                                                       │
├──── TRUSTED (must be honest for system to work correctly) ───────────┤
│                                                                       │
│  ┌─────────────┐   ┌──────────────┐   ┌───────────────────────────┐  │
│  │ Relayer      │   │ Liquidation  │   │ Protocol Admin            │  │
│  │ (liveness,   │   │ Bot / Key    │   │ (does not insert          │  │
│  │  not for     │   │ (privacy of  │   │  backdoors)               │  │
│  │  privacy*)   │   │  position    │   │                           │  │
│  └─────────────┘   │  data)       │   └───────────────────────────┘  │
│                     └──────────────┘                                  │
│                                                                       │
├──── USER-CONTROLLED (user's own security responsibility) ────────────┤
│                                                                       │
│  ┌─────────────┐   ┌──────────────┐   ┌───────────────────────────┐  │
│  │ Secret Key   │   │ Note Secrets │   │ Client Device             │  │
│  │ Storage      │   │ (nonce,      │   │ (browser, OS)             │  │
│  └─────────────┘   │  backup)     │   └───────────────────────────┘  │
│                     └──────────────┘                                  │
│                                                                       │
└───────────────────────────────────────────────────────────────────────┘

* Relayer sees IP + timing but cannot steal funds or forge proofs.
  Privacy vs relayer depends on user using Tor/VPN or self-relaying.
```

### 4.1 Trust Boundary Crossings

| Crossing | Data Exposed | Risk |
|---|---|---|
| Client → Relayer | IP address, proof bytes, public inputs, timing | Privacy (IP correlation) |
| Client → Indexer | Query patterns (which leaf index, which root) | Privacy (access pattern leakage) |
| Relayer → Blockchain | Transaction data (proof + public inputs) | Public by design |
| PrivacyVault → LendingAdapter | Asset, amount (pooled, not per-user) | Minimal (aggregated) |
| LendingAdapter → Morpho/Curvance | Supply/borrow calls from vault address | Vault position is public, individual users are not |
| Liquidation Bot → Position Data | Decrypted position metadata | Privacy (bot operator sees all positions) |
| Admin → Contracts | Configuration changes, key updates | Integrity (malicious config) |

---

## 5. Attack Surface Analysis

### 5.1 Attack Surface Map

```
                              ATTACK SURFACE
                                    │
            ┌───────────────────────┼───────────────────────┐
            │                       │                       │
      ┌─────▼──────┐        ┌──────▼───────┐       ┌──────▼───────┐
      │ ON-CHAIN    │        │ OFF-CHAIN     │       │ CLIENT       │
      └─────┬──────┘        └──────┬───────┘       └──────┬───────┘
            │                      │                      │
    ┌───────┼───────┐      ┌───────┼───────┐      ┌──────┼───────┐
    │       │       │      │       │       │      │      │       │
    ▼       ▼       ▼      ▼       ▼       ▼      ▼      ▼       ▼
 Contracts Circuits Oracle Relayer Indexer Liq.  Keys  Proof   Note
 (Solidity)(Noir)   Feeds  API    API    Bot   Mgmt   Gen    Storage
```

### 5.2 Surface Area by Component

| Component | Entry Points | Exposed To |
|---|---|---|
| **PrivacyVault** | `deposit()`, `borrow()`, `repay()`, `withdraw()`, `liquidate()`, admin functions | Any on-chain caller |
| **ZKVerifier** | `verify()`, `setVerificationKey()` | PrivacyVault (verify), Admin (setVK) |
| **PositionManager** | `insertLeaf()`, `markNullified()` | PrivacyVault only |
| **Relayer.sol** | `relay()`, admin functions | Relayer service EOA, Admin |
| **Relayer API** | `POST /relay`, `GET /status`, `GET /fee-estimate` | Internet (rate-limited) |
| **Indexer API** | GraphQL endpoint | Internet (read-only) |
| **Liquidation Bot** | Internal monitoring loop | Not directly exposed |
| **Client proof gen** | User's browser/device | User's local environment |
| **Note storage** | Browser localStorage / encrypted file | User's local environment |

---

## 6. Threat Catalogue

### 6.1 Smart Contract Threats

#### T-SC-01: Reentrancy in PrivacyVault

| Field | Value |
|---|---|
| **STRIDE** | Tampering, Elevation of Privilege |
| **Adversary** | A7 (Malicious User) |
| **Description** | Attacker exploits reentrancy in `deposit()`, `withdraw()`, or `liquidate()` where external calls are made to lending adapters or token transfers before state updates. |
| **Preconditions** | State update (Merkle insert, nullifier mark) happens after external call |
| **Impact** | Critical — drain funds from vault |
| **Likelihood** | Medium (well-known pattern, but complex interaction with ZK verification) |
| **Mitigation** | 1. Use OpenZeppelin `ReentrancyGuard` on all external functions. 2. Follow checks-effects-interactions pattern: verify proof → mark nullifier → update Merkle tree → then make external calls. 3. Use `SafeERC20` for all token transfers. |
| **Residual Risk** | Low after mitigation |

#### T-SC-02: Malicious Adapter Registration

| Field | Value |
|---|---|
| **STRIDE** | Elevation of Privilege |
| **Adversary** | A5 (Malicious Admin) |
| **Description** | Admin registers a malicious lending adapter that steals funds during `supply()` or `borrow()` calls instead of interacting with a real lending protocol. |
| **Preconditions** | Compromised admin key or malicious insider |
| **Impact** | Critical — all future deposits/borrows routed through malicious adapter are stolen |
| **Likelihood** | Low (requires admin compromise) |
| **Mitigation** | 1. Timelock on `registerAdapter()` (e.g., 48-hour delay). 2. Multisig admin (3-of-5 minimum). 3. Adapter code must be verified on-chain. 4. Governance vote for new adapters (future). |
| **Residual Risk** | Low after mitigation |

#### T-SC-03: Verification Key Replacement

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A5 (Malicious Admin) |
| **Description** | Admin replaces a circuit's verification key in `ZKVerifier` with one that accepts arbitrary proofs, enabling the attacker to forge proofs (borrow without collateral, withdraw others' funds). |
| **Preconditions** | Admin access to `setVerificationKey()` |
| **Impact** | Critical — complete system compromise |
| **Likelihood** | Low (requires admin compromise) |
| **Mitigation** | 1. Timelock on `setVerificationKey()` (minimum 7-day delay). 2. Emit `VerificationKeyUpdated` event with VK hash for public monitoring. 3. Multisig admin. 4. Consider making VKs immutable after initial deployment (no `setVerificationKey` — redeploy ZKVerifier instead). |
| **Residual Risk** | Very Low if VKs are immutable |

#### T-SC-04: Merkle Tree Overflow / Corruption

| Field | Value |
|---|---|
| **STRIDE** | Denial of Service |
| **Adversary** | A7 (Malicious User) |
| **Description** | Attacker fills the Merkle tree (2^20 = 1,048,576 leaves) by creating many small deposits, preventing legitimate users from depositing. |
| **Preconditions** | No minimum deposit or cost is prohibitively low |
| **Impact** | Medium — DoS on new deposits (existing positions unaffected) |
| **Likelihood** | Low (requires ~1M transactions, expensive even at low gas) |
| **Mitigation** | 1. Enforce minimum deposit amount per denomination. 2. Protocol fee on deposits. 3. Governance can deploy a new PositionManager with a fresh tree and migrate the root. |
| **Residual Risk** | Low |

#### T-SC-05: Stale Merkle Root Exploitation

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A7 (Malicious User) |
| **Description** | User generates a proof against root R(n). Before submitting, another user nullifies the same note. The proof is still valid because R(n) is in the root history window. Result: double-spend. |
| **Preconditions** | Root history window is too large; same note nullified between proof generation and submission |
| **Impact** | Critical — double-spend |
| **Likelihood** | Low (nullifier check prevents this — even with stale root, nullifier is checked against global set) |
| **Mitigation** | The nullifier set is independent of the Merkle root. Even if a proof references an old root, the nullifier uniqueness check prevents double-spend. **This is not actually exploitable** because the nullifier derived from a note is deterministic. |
| **Residual Risk** | None (by design) |

#### T-SC-06: Flash Loan Oracle Manipulation

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A2 (MEV Searcher) |
| **Description** | Attacker uses a flash loan to manipulate the oracle price, then submits a borrow proof with inflated collateral value, borrows more than their collateral supports, and repays the flash loan. |
| **Preconditions** | Oracle is manipulable within a single transaction (spot price oracle) |
| **Impact** | Critical — protocol insolvency (bad debt) |
| **Likelihood** | Medium-High if using spot price oracles |
| **Mitigation** | 1. Use TWAP (Time-Weighted Average Price) oracles, not spot prices. 2. On-chain price tolerance check: `abs(proofPrice - currentPrice) / currentPrice <= MAX_DEVIATION` (e.g., 2%). 3. Use Chainlink or protocol-native oracles with manipulation resistance. 4. Consider a price freshness window (price must be from within last N blocks). |
| **Residual Risk** | Low with TWAP + deviation check |

---

### 6.2 ZK Circuit Threats

#### T-ZK-01: Under-constrained Circuit (Soundness Break)

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A7 (Malicious User) |
| **Description** | A bug in a Noir circuit allows a prover to generate a valid proof for a false statement. Examples: missing range check allows negative amounts; missing ownership check allows anyone to spend a note; incomplete health factor check allows undercollateralized borrows. |
| **Preconditions** | Bug in circuit constraints |
| **Impact** | Critical — depending on which constraint is missing: fund theft, unauthorized access, protocol insolvency |
| **Likelihood** | Medium (ZK circuit bugs are notoriously subtle) |
| **Mitigation** | 1. Formal verification of circuit constraints (Noir tooling is evolving). 2. Multiple independent audits by ZK-specialized firms. 3. Extensive test suite with adversarial test cases. 4. Staged rollout with deposit caps. 5. Bug bounty program. |
| **Residual Risk** | Medium (ZK circuit bugs are hard to find even in audits) |

#### T-ZK-02: Fixed-Point Arithmetic Overflow

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A7 (Malicious User) |
| **Description** | Health factor computation inside the circuit uses fixed-point arithmetic (scaled by 10^18). Multiplying two 10^18-scaled values produces a 10^36 result, potentially overflowing the field element (Noir's BN254 field is ~254 bits, or ~10^76). Carefully crafted inputs could cause silent overflow that bypasses health factor checks. |
| **Preconditions** | Arithmetic operations not properly range-checked |
| **Impact** | High — undercollateralized borrows |
| **Likelihood** | Medium |
| **Mitigation** | 1. Use Noir's `u128` type with explicit range checks for intermediate values. 2. Decompose large multiplications: `(a * b) / c` → `(a / c) * b` when safe. 3. Add explicit overflow assertions: `assert(result < MAX_SAFE_VALUE)`. 4. Fuzz testing with extreme values (max uint128, tiny amounts, large prices). |
| **Residual Risk** | Low after mitigation + audit |

#### T-ZK-03: Nullifier Collision

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A7 (Malicious User) |
| **Description** | If two different notes produce the same nullifier, or if a user can craft a note whose nullifier matches an already-used nullifier, they could either: (a) prevent a legitimate user from spending their note (griefing), or (b) spend a note that was supposed to be nullified (double-spend). |
| **Preconditions** | Collision in `Pedersen(secretKey, commitment, actionNonce)` |
| **Impact** | Critical (if double-spend), Medium (if griefing) |
| **Likelihood** | Very Low (Pedersen collision resistance is ~2^127 for BN254) |
| **Mitigation** | 1. Pedersen hash collision resistance is a fundamental cryptographic assumption. 2. Nullifier includes `secretKey` (user-specific) and `commitment` (note-specific) and `actionNonce` (action-specific), making collisions computationally infeasible. |
| **Residual Risk** | Negligible (cryptographic hardness) |

#### T-ZK-04: Proof Malleability

| Field | Value |
|---|---|
| **STRIDE** | Tampering, Repudiation |
| **Adversary** | A2 (MEV Searcher), A3 (Malicious Relayer) |
| **Description** | An adversary observes a proof in the mempool and creates a modified version that is still valid but changes the recipient address or relayer fee. This allows stealing funds or redirecting transactions. |
| **Preconditions** | The proving system allows proof malleability |
| **Impact** | Critical — fund theft |
| **Likelihood** | Low (Ultraplonk proofs are not malleable — the proof is bound to all public inputs) |
| **Mitigation** | 1. Ultraplonk/Honk proofs are bound to their public inputs by construction. Changing any public input invalidates the proof. 2. Recipient address and relayer address are public inputs verified in-circuit. 3. The Relayer.sol contract checks that `relayerAddress` in the proof matches `msg.sender`. |
| **Residual Risk** | None (by construction of proving system) |

---

### 6.3 Off-chain Infrastructure Threats

#### T-OFF-01: Relayer IP Correlation

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A3 (Malicious Relayer), A6 (State Actor compelling relayer) |
| **Description** | The Relayer receives proof submissions over HTTPS and can log the IP address, timing, and proof data. By correlating IP with on-chain transaction timing, the Relayer (or an authority compelling the Relayer) can link users to their privacy-preserving transactions. |
| **Preconditions** | User does not use Tor/VPN; Relayer logs or is compelled to log |
| **Impact** | High — complete deanonymization for affected users |
| **Likelihood** | High (Relayer inherently sees IP) |
| **Mitigation** | 1. **Primary:** Users should connect via Tor or a VPN. Document this prominently. 2. **Secondary:** Relayer should enforce a no-log policy (verifiable via SGX enclave in future). 3. **Tertiary:** Support self-relay (user submits tx directly from fresh wallet). 4. **Future:** Decentralized relayer network where no single relayer sees all traffic. 5. **Future:** Onion-routed relay submissions (user → relay1 → relay2 → chain). |
| **Residual Risk** | Medium (depends on user behavior; Tor/VPN usage cannot be enforced) |

#### T-OFF-02: Relayer Censorship

| Field | Value |
|---|---|
| **STRIDE** | Denial of Service |
| **Adversary** | A3 (Malicious Relayer), A6 (State Actor) |
| **Description** | Relayer refuses to submit certain transactions — either selectively (targeting specific users) or completely (shutting down). Users who depend on the Relayer for gasless transactions are locked out. |
| **Preconditions** | User cannot self-relay (no gas in any wallet) |
| **Impact** | Medium — temporary DoS (funds are safe, just inaccessible until self-relay) |
| **Likelihood** | Medium |
| **Mitigation** | 1. Multiple authorized relayers (anyone can run one). 2. Self-relay is always possible — user funds a fresh wallet and submits directly. 3. Contract does not enforce relayer usage — `borrow()`, `withdraw()` etc. are public functions. 4. Prominent UX option: "Submit directly (requires gas)". |
| **Residual Risk** | Low (inconvenience, not fund loss) |

#### T-OFF-03: Relayer Front-Running

| Field | Value |
|---|---|
| **STRIDE** | Tampering |
| **Adversary** | A3 (Malicious Relayer) |
| **Description** | Relayer sees the proof and public inputs before submission. Could the relayer: (a) extract the proof and submit from a different address to steal the relayer fee? (b) front-run the borrow to capture MEV? |
| **Preconditions** | Relayer has early access to proof data |
| **Impact** | Medium — fee theft or MEV extraction |
| **Likelihood** | Low (mitigated by design) |
| **Mitigation** | 1. The `relayerAddress` is a public input to the ZK proof. The proof is only valid when `msg.sender` matches this address. A different relayer cannot use the proof. 2. The Relayer.sol contract enforces `msg.sender == relayerAddress` from the proof's public inputs. 3. For MEV: the borrow amount and recipient are fixed in the proof. The relayer cannot change them. |
| **Residual Risk** | None (by design) |

#### T-OFF-04: Malicious Indexer

| Field | Value |
|---|---|
| **STRIDE** | Tampering, Information Disclosure |
| **Adversary** | Compromised Indexer operator |
| **Description** | Malicious Indexer serves incorrect Merkle tree data. If a user generates a proof against a wrong Merkle root or wrong path, the proof will be valid but reference a non-existent note. Alternatively, the Indexer could track user query patterns to infer which notes belong to which user. |
| **Preconditions** | User trusts Indexer data without verification |
| **Impact** | Medium — wasted proof generation (proof will fail on-chain since root won't match) or privacy leakage (query patterns) |
| **Likelihood** | Medium |
| **Mitigation** | 1. **Client-side root verification:** Client checks that the Indexer-provided root matches an on-chain root (via direct RPC call) before generating a proof. 2. **Query privacy:** Client downloads the entire Merkle tree state rather than querying individual leaf indices. 3. **Multiple Indexers:** Client can cross-reference data from multiple independent Indexers. 4. **Self-indexing:** Power users can run their own Indexer. |
| **Residual Risk** | Low (client verifies root; incorrect data wastes time but doesn't compromise funds or privacy) |

#### T-OFF-05: Liquidation Key Compromise

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A4 (Compromised Liquidation Bot Operator), A6 (State Actor) |
| **Description** | The liquidation key can decrypt all position metadata (collateral amounts, debt amounts, health factors). If compromised, every user's position details are exposed. |
| **Preconditions** | Single point of failure for liquidation key |
| **Impact** | High — complete position privacy break (but not fund theft — key cannot move funds) |
| **Likelihood** | Medium (single key holder is a realistic attack target) |
| **Mitigation** | 1. **Threshold decryption:** Use N-of-M key shares (e.g., 3-of-5). No single party can decrypt. 2. **Hardware Security Module (HSM):** Store key in tamper-resistant hardware. 3. **Key rotation:** Periodically rotate the liquidation key pair and re-encrypt active positions. 4. **Minimize data:** Only encrypt the minimum data needed for health factor calculation (amount, debt, oracle pair) — not user identity. 5. **Alternative design:** Explore optimistic liquidation (no encrypted data needed — self-reported health with challenge period). |
| **Residual Risk** | Medium (threshold decryption reduces but doesn't eliminate risk) |

---

### 6.4 Client-Side Threats

#### T-CL-01: Note Secret Loss

| Field | Value |
|---|---|
| **STRIDE** | Denial of Service (to self) |
| **Adversary** | N/A (user error) |
| **Description** | User loses their `secretKey` or note data (browser storage cleared, device lost, etc.). Without the secret key, the note cannot be spent and funds are permanently locked. |
| **Preconditions** | No backup mechanism |
| **Impact** | Critical — permanent fund loss for affected user |
| **Likelihood** | High (users routinely lose data) |
| **Mitigation** | 1. **Encrypted backup to cloud:** Encrypt note data with a user-chosen password and store on a backend server (privacy-preserving — server cannot decrypt). 2. **Mnemonic derivation:** Derive `secretKey` from a BIP-39 mnemonic so users can regenerate from seed phrase. 3. **Social recovery (future):** Shamir's Secret Sharing of the secret key. 4. **Prominent UI warnings:** "Back up your seed phrase. No recovery without it." |
| **Residual Risk** | Medium (depends on user behavior) |

#### T-CL-02: Note Secret Theft

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure, Elevation of Privilege |
| **Adversary** | Malware, malicious browser extension, physical access |
| **Description** | Attacker gains access to the user's `secretKey` and note data. Can spend all of the user's notes (withdraw, borrow against collateral). |
| **Preconditions** | Compromised client device |
| **Impact** | Critical — complete fund theft for affected user |
| **Likelihood** | Medium (client-side attacks are common in crypto) |
| **Mitigation** | 1. **Encrypt note data at rest** (AES-256-GCM with password-derived key). 2. **Hardware wallet integration (future):** Store secret key in hardware wallet; sign proof generation requests. 3. **Session timeout:** Auto-lock after inactivity. 4. **Spending limits:** Optional per-note spending limit (enforced in circuit). |
| **Residual Risk** | Medium (client-side security is fundamentally limited) |

#### T-CL-03: Malicious Frontend

| Field | Value |
|---|---|
| **STRIDE** | Tampering, Information Disclosure |
| **Adversary** | Supply chain attacker, compromised CDN |
| **Description** | The web frontend is compromised (supply chain attack, CDN hijack, DNS poisoning). Modified frontend exfiltrates user secrets or generates proofs that send funds to attacker-controlled addresses. |
| **Preconditions** | User loads compromised frontend code |
| **Impact** | Critical — fund theft and privacy break |
| **Likelihood** | Medium (supply chain attacks are increasingly common) |
| **Mitigation** | 1. **Subresource Integrity (SRI)** for all loaded scripts. 2. **Content Security Policy (CSP)** headers. 3. **IPFS/Arweave hosting** with content-addressed loading (hash-verified). 4. **Open-source frontend** so users can self-host. 5. **Desktop/CLI client** alternative (not web-dependent). 6. **Code signing** of releases. |
| **Residual Risk** | Medium (web security is inherently fragile) |

---

### 6.5 Cross-Cutting Threats

#### T-CC-01: Timing Correlation Attack

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A1 (Observer), A6 (State Actor) |
| **Description** | Adversary correlates the timing of deposits with subsequent operations. Example: Alice deposits 10 ETH at block N. At block N+5, a borrow occurs. If Alice is the only depositor in that window, the borrow is likely hers. |
| **Preconditions** | Small anonymity set, short wait time between operations |
| **Impact** | High — deanonymization |
| **Likelihood** | High (especially during early adoption with few users) |
| **Mitigation** | 1. **Encourage users to wait** between deposit and subsequent operations (UI suggestion: "Wait at least 1 hour for optimal privacy"). 2. **Fixed denominations** reduce amount-based correlation. 3. **Decoy transactions** (the system or other users generate noise — but this adds cost). 4. **Batched operations** by the Relayer (submit multiple proofs in a single block). 5. **Privacy score** displayed in UI based on anonymity set size. |
| **Residual Risk** | Medium-High (fundamentally limited by anonymity set size) |

#### T-CC-02: Amount Correlation Attack

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A1 (Observer) |
| **Description** | Depositing 7.31 ETH and later withdrawing 7.31 ETH creates a strong correlation. Even with timing delay, unique amounts are linkable. |
| **Preconditions** | Non-standard deposit amounts |
| **Impact** | High — deanonymization |
| **Likelihood** | High (users naturally use arbitrary amounts) |
| **Mitigation** | 1. **Enforce fixed denominations** (0.1, 1, 10, 100 ETH). Only allow deposits in these amounts. 2. **Multiple notes:** A user depositing 7.3 ETH deposits as 1+1+1+1+1+1+1+0.1+0.1+0.1 = seven 1-ETH notes and three 0.1-ETH notes. 3. **Partial withdrawals** should also use fixed denominations. |
| **Residual Risk** | Low with strict denomination enforcement |

#### T-CC-03: Graph Analysis (Deposit-Withdraw Linking)

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A6 (State Actor with full chain data) |
| **Description** | Even with timing and amount protections, a sophisticated adversary can build a transaction graph: all deposits into the vault, all withdrawals out, and use statistical techniques (e.g., Bayesian inference on amounts, timing, gas patterns) to probabilistically link deposits to withdrawals. |
| **Preconditions** | Sufficient on-chain data; sophisticated analysis tools |
| **Impact** | Medium-High — probabilistic deanonymization |
| **Likelihood** | Medium (requires significant effort; effectiveness depends on anonymity set) |
| **Mitigation** | 1. Large anonymity set (more users = harder analysis). 2. Fixed denominations. 3. Long wait times. 4. **Internal transfers** (note-to-note) that don't touch the deposit/withdrawal boundary. 5. **Mixing rounds** (future) — periodic shuffling of notes within the tree. |
| **Residual Risk** | Medium (statistical attacks improve with more data; mitigation is probabilistic) |

#### T-CC-04: Monad-Specific: Parallel Execution Side Channels

| Field | Value |
|---|---|
| **STRIDE** | Information Disclosure |
| **Adversary** | A2 (MEV Searcher), A6 (State Actor) |
| **Description** | Monad's parallel execution engine may create side channels. If the execution of privacy transactions touches different state slots depending on the note being spent (e.g., different Merkle tree branches), a validator or observer with execution traces could narrow down which notes are being accessed. |
| **Preconditions** | Access to Monad execution traces; parallel execution leaks access patterns |
| **Impact** | Medium — partial deanonymization |
| **Likelihood** | Low (speculative; depends on Monad's execution model details) |
| **Mitigation** | 1. **Constant-time Merkle tree access** (access all branches regardless of which leaf is being proved — expensive but eliminates the channel). 2. **Monitor Monad's execution model** as it evolves. 3. **Consult with Monad team** on access pattern visibility. |
| **Residual Risk** | Unknown (requires Monad-specific research) |

---

## 7. Privacy Analysis

### 7.1 Privacy Definitions

We analyze privacy using three formal properties:

| Property | Definition | Status |
|---|---|---|
| **Sender Anonymity** | An observer cannot determine which note was consumed in an operation | Achieved (ZK proof + Merkle tree) |
| **Amount Confidentiality** | An observer cannot determine the collateral or debt amounts in a note | Achieved (committed in Pedersen hash) |
| **Unlinkability** | An observer cannot link two operations to the same user | Conditionally achieved (see limitations) |

### 7.2 Anonymity Set Analysis

The **anonymity set** for an operation is the number of notes that could plausibly be the one being consumed.

```
Anonymity Set Size = (Total active notes) - (notes with incompatible parameters)
```

**Incompatible parameters** reduce the set:
- Different protocol (Morpho vs Curvance) — public in the proof
- Different asset type — may be inferable from borrow asset
- Notes created after the proof's Merkle root — impossible to reference

**Minimum viable anonymity set:** We recommend the system display a "privacy health" indicator:

| Anonymity Set | Privacy Level | UI Indicator |
|---|---|---|
| < 10 | Poor | Red warning |
| 10 – 50 | Fair | Yellow |
| 50 – 200 | Good | Green |
| > 200 | Strong | Green + shield icon |

### 7.3 Information Leakage per Operation

| Operation | Public Information | Private Information |
|---|---|---|
| **Deposit** | Depositor address, amount, asset, protocol | Note contents (owner, nonce) |
| **Borrow** | Borrow amount, borrow asset, recipient address, oracle prices, nullifier, new commitment | Which note was consumed, collateral amount, health factor, user identity |
| **Repay** | Repay amount, repay asset, nullifier, new commitment | Which note was consumed, remaining debt, user identity |
| **Withdraw** | Withdraw amount, recipient address, nullifier, new commitment (or 0) | Which note was consumed, remaining position, user identity |
| **Liquidate** | Liquidation amount, oracle prices, nullifier, new commitment, liquidator address | Which note was liquidated, position details |

### 7.4 Temporal Privacy Degradation

Privacy degrades over time as more data accumulates:

```
Privacy Score = f(anonymity_set_size, time_since_last_operation, correlation_resistance)

Where:
  correlation_resistance = {
    1.0  if using fixed denominations + long wait + Tor
    0.7  if using fixed denominations + short wait
    0.3  if using arbitrary amounts
    0.1  if using same wallet for deposit and withdrawal
  }
```

> **TODO:** Formalize this into a quantitative privacy metric that can be computed client-side and displayed to users.

---

## 8. Cryptographic Assumptions

The security of the system rests on the following cryptographic assumptions:

### 8.1 Core Assumptions

| Assumption | Used For | Consequence if Broken |
|---|---|---|
| **Discrete Log Problem (DLP) on BN254** | Pedersen commitment hiding/binding | All commitments broken; notes readable; forgeable |
| **Collision Resistance of Pedersen Hash** | Merkle tree integrity, nullifier uniqueness | Merkle proofs forgeable; double-spend possible |
| **Ultraplonk Soundness** | ZK proof verification | Invalid proofs accepted; arbitrary state changes |
| **Ultraplonk Zero-Knowledge** | Privacy of private inputs | Note contents leaked from proofs |
| **BN254 Pairing Assumption** | Ultraplonk verification | Proof verification unreliable |

### 8.2 Assumption Strength

| Assumption | Strength | Notes |
|---|---|---|
| DLP on BN254 | ~128-bit security | Well-studied; standard in ZK systems |
| Pedersen Collision Resistance | ~128-bit security | Follows from DLP |
| Ultraplonk Soundness | Computational | Based on algebraic group model + random oracle model |
| Ultraplonk ZK | Computational | Based on DLP |

### 8.3 Quantum Threat Assessment

| Component | Quantum Vulnerable? | Migration Path |
|---|---|---|
| Pedersen Hash (BN254) | Yes (Shor's algorithm breaks DLP) | Migrate to Poseidon over post-quantum field |
| Ultraplonk Proofs | Yes (pairing-based) | Migrate to STARK-based proofs (hash-based, post-quantum) |
| ECDSA (Ethereum signing) | Yes | Migrate to post-quantum signatures (broader Ethereum issue) |

**Timeline:** Quantum computers capable of breaking BN254 are estimated to be 10-20+ years away. However, the "harvest now, decrypt later" threat means on-chain data committed today could be deanonymized in the future.

**Mitigation:** Monitor NIST post-quantum standardization. Plan migration path to STARK-based proofs and post-quantum hash functions when Noir supports them.

---

## 9. Economic Attack Analysis

### 9.1 Griefing Attacks

| Attack | Cost to Attacker | Damage to Protocol | ROI for Attacker |
|---|---|---|---|
| Merkle tree filling | ~1M tx * gas cost (~$500K at $0.50/tx) | DoS on new deposits | Negative (no profit) |
| Relayer spamming (invalid proofs) | Rate-limited; ~$0/proof | Relayer wastes CPU on pre-verification | Negative |
| Dust deposits | Minimum denomination enforced | Minimal (just adds tree leaves) | Negative |

**Conclusion:** Griefing attacks are economically irrational due to costs and mitigations.

### 9.2 Profitable Attacks

| Attack | Capital Required | Expected Profit | Mitigation |
|---|---|---|---|
| Oracle manipulation + undercollateralized borrow | Flash loan (no capital) | Up to TVL of affected asset | TWAP oracle, price deviation check |
| Circuit exploit (under-constrained) | Low (just gas) | Up to TVL | Audits, formal verification, deposit caps |
| Admin key compromise | Social engineering / hacking | Up to TVL | Multisig, timelock, immutable VKs |
| Liquidation front-running (via leaked position data) | Capital for liquidation | Liquidation bonus (~5-10%) | Threshold decryption, MEV protection |

### 9.3 Protocol Insolvency Scenario

**Worst case:** A circuit bug allows an attacker to borrow without sufficient collateral (T-ZK-01). The attacker creates a note claiming 1000 ETH collateral (but only deposited 1 ETH), borrows 800 ETH worth of stablecoins, and disappears.

**Impact:** The lending protocol (Morpho/Curvance) now has bad debt from the vault's position. All privacy users' collateral is at risk because the vault holds pooled funds.

**Mitigation layers:**

```
Layer 1: Circuit audit + formal verification → prevent the bug
Layer 2: Deposit caps → limit exposure ($1M max TVL during beta)
Layer 3: Gradual cap increase → only after audit + time in production
Layer 4: Insurance fund → protocol revenue builds a reserve
Layer 5: Socialized loss → if all else fails, loss distributed across depositors (last resort)
```

### 9.4 Deposit Cap Schedule

| Phase | Duration | Max TVL | Rationale |
|---|---|---|---|
| Alpha | 0-3 months | $100K | Circuit testing with real funds |
| Beta | 3-6 months | $1M | Post-audit, limited exposure |
| Production | 6-12 months | $10M | Proven track record |
| Scale | 12+ months | Unlimited | Full confidence |

---

## 10. Incident Response Playbook

### 10.1 Severity Levels

| Level | Definition | Response Time | Examples |
|---|---|---|---|
| **P0** | Active fund loss or imminent threat | Immediate (< 15 min) | Circuit exploit in progress, admin key compromised |
| **P1** | Potential fund loss or privacy break | < 1 hour | Suspicious transactions, oracle anomaly, VK change detected |
| **P2** | Service degradation | < 4 hours | Relayer down, Indexer serving stale data |
| **P3** | Minor issue | < 24 hours | UI bug, non-critical event monitoring gap |

### 10.2 P0 Response: Circuit Exploit / Fund Drain

```
STEP 1: CONTAIN (< 15 minutes)
├── Call PrivacyVault.pause() via multisig
├── Alert team via Signal/Telegram war room
├── Confirm pause is effective (no new transactions)
└── Notify Morpho/Curvance teams if their protocol is affected

STEP 2: ASSESS (15 min - 1 hour)
├── Identify the exploit transaction(s)
├── Determine attack vector (circuit bug? contract bug? oracle?)
├── Estimate total loss
├── Determine if attacker can continue (are funds still at risk?)
└── Assess if underlying lending protocol positions are healthy

STEP 3: MITIGATE (1-4 hours)
├── If circuit bug: prepare new circuit + verification key
├── If contract bug: prepare patched contract (if upgradeable)
├── If oracle manipulation: work with oracle provider
├── Block attacker's addresses (if identifiable) at adapter level
└── Coordinate with Morpho/Curvance for joint response

STEP 4: RECOVER (4-24 hours)
├── Deploy fixed contracts/circuits
├── Migrate state (Merkle tree) to new contracts if needed
├── Unpause with deposit cap reduced to 0 (withdrawals only)
├── Gradually re-enable deposits after verification
└── Post-mortem report

STEP 5: COMMUNICATE (ongoing)
├── User notification via frontend banner
├── Public incident report within 24 hours
├── Detailed post-mortem within 7 days
└── Compensation plan for affected users (if applicable)
```

### 10.3 P1 Response: Potential Privacy Break

```
STEP 1: ASSESS (< 1 hour)
├── Determine scope: how many users potentially affected?
├── Determine vector: Relayer logs? Liquidation key? On-chain analysis?
├── Is the break ongoing or historical?
└── Can it be stopped?

STEP 2: MITIGATE (1-4 hours)
├── If Relayer: rotate Relayer infrastructure, purge any logs
├── If Liquidation key: initiate key rotation, re-encrypt positions
├── If on-chain analysis: assess and document; may not be stoppable
└── Notify potentially affected users (if identifiable without worsening the breach)

STEP 3: HARDEN (1-7 days)
├── Implement additional mitigations for the specific vector
├── Review all trust boundaries for similar weaknesses
├── Update threat model
└── Public transparency report (without revealing exploit details that could be reused)
```

### 10.4 Monitoring Requirements

| Monitor | What to Watch | Alert Condition | Severity |
|---|---|---|---|
| **Contract pause status** | `PrivacyVault.paused()` | Unexpected pause | P0 |
| **VK changes** | `VerificationKeyUpdated` events | Any VK change | P1 |
| **Adapter changes** | `AdapterRegistered` events | New adapter registered | P1 |
| **Large operations** | Borrow/withdraw amounts | Single operation > 10% of TVL | P1 |
| **Nullifier anomalies** | Rate of nullifier usage | Spike in nullifications | P1 |
| **Oracle deviation** | Oracle price vs external feed | > 5% deviation | P1 |
| **Relayer balance** | Relayer EOA balance | Below threshold | P2 |
| **Relayer uptime** | Health endpoint | Down > 5 minutes | P2 |
| **Indexer lag** | Last processed block vs chain head | > 10 blocks behind | P2 |
| **Merkle tree utilization** | `nextLeafIndex / MAX_LEAVES` | > 80% capacity | P2 |
| **Admin key usage** | Any admin function call | Any call | P1 |

---

## 11. Risk Matrix Summary

### 11.1 Heat Map

```
              LIKELIHOOD
              Low        Medium       High
         ┌───────────┬───────────┬───────────┐
Critical │ T-SC-02   │ T-ZK-01   │           │
         │ T-SC-03   │ T-CL-02   │           │
         │ T-SC-05*  │           │ T-CL-01   │
         │ T-ZK-03   │           │           │
IMPACT   ├───────────┼───────────┼───────────┤
High     │ T-ZK-04*  │ T-SC-06   │ T-OFF-01  │
         │           │ T-ZK-02   │ T-CC-01   │
         │           │ T-OFF-05  │ T-CC-02   │
         │           │ T-CC-03   │           │
         ├───────────┼───────────┼───────────┤
Medium   │ T-CC-04   │ T-OFF-02  │           │
         │           │ T-OFF-04  │           │
         │           │ T-CL-03   │           │
         ├───────────┼───────────┼───────────┤
Low      │ T-SC-04   │           │           │
         │ T-OFF-03* │           │           │
         └───────────┴───────────┴───────────┘

* Not actually exploitable (by design). Included for completeness.
```

### 11.2 Top Risks Requiring Immediate Attention

| Rank | Threat ID | Name | Risk Score | Priority Action |
|---|---|---|---|---|
| 1 | T-ZK-01 | Under-constrained circuit | Critical / Medium | Multiple ZK-specialized audits before mainnet |
| 2 | T-SC-06 | Flash loan oracle manipulation | Critical / Medium-High | Implement TWAP + price deviation check in contracts |
| 3 | T-CC-01 | Timing correlation | High / High | Enforce wait times, implement batched relay |
| 4 | T-CC-02 | Amount correlation | High / High | Enforce fixed denominations at contract level |
| 5 | T-OFF-01 | Relayer IP correlation | High / High | Document Tor/VPN requirement; build self-relay UX |
| 6 | T-CL-01 | Note secret loss | Critical / High | Implement mnemonic-derived keys before launch |
| 7 | T-OFF-05 | Liquidation key compromise | High / Medium | Design threshold decryption scheme |
| 8 | T-CL-03 | Malicious frontend | Critical / Medium | IPFS hosting + CSP + SRI |
| 9 | T-SC-01 | Reentrancy | Critical / Medium | ReentrancyGuard + checks-effects-interactions |
| 10 | T-SC-03 | VK replacement | Critical / Low | Immutable VKs or 7-day timelock |

### 11.3 Residual Risk Acceptance

After all mitigations are implemented, the following residual risks must be accepted:

1. **Anonymity set dependency:** Privacy strength is directly proportional to user adoption. Early users have weaker privacy. **Accepted** — inherent to all privacy pools.

2. **Client-side security:** Users who lose secrets lose funds. Users with compromised devices lose funds. **Accepted** — same as all self-custodial crypto.

3. **ZK circuit correctness:** Despite audits, a subtle circuit bug could exist. **Accepted** — mitigated by deposit caps and staged rollout.

4. **Quantum future threat:** Committed data could be deanonymized by future quantum computers. **Accepted** — industry-wide issue; migration path exists.

5. **Regulatory risk:** The system could be ordered to shut down or add compliance features. **Accepted** — compliance hooks are part of the design (view keys).

---

## Appendix: STRIDE Summary Table

| STRIDE Category | Count | Most Severe |
|---|---|---|
| **S**poofing | 2 | T-ZK-04 (proof malleability — mitigated by design) |
| **T**ampering | 7 | T-ZK-01 (under-constrained circuit) |
| **R**epudiation | 1 | T-ZK-04 (mitigated) |
| **I**nformation Disclosure | 8 | T-OFF-01 (relayer IP correlation) |
| **D**enial of Service | 3 | T-CL-01 (note secret loss) |
| **E**levation of Privilege | 3 | T-SC-02 (malicious adapter registration) |

---

*End of Threat Model*
