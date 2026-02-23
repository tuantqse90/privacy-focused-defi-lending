# ZK Privacy Middleware — Compliance & Legal Framework

## v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team — Legal & Compliance Working Group
**Related:** [Technical Specification](./TECHNICAL_SPEC.md) | [Threat Model](./THREAT_MODEL.md) | [Tokenomics & Fee Model](./TOKENOMICS_FEE_MODEL.md)

> **DISCLAIMER:** This document is for informational and planning purposes only. It does NOT constitute legal advice. The analysis herein reflects the authors' understanding of the regulatory landscape as of February 2026 and may become outdated as regulations evolve. Any entity deploying or operating this protocol MUST engage qualified legal counsel in each relevant jurisdiction before launch. Nothing in this document creates an attorney-client relationship or should be relied upon as a substitute for professional legal advice.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Regulatory Landscape Analysis](#2-regulatory-landscape-analysis)
3. [Compliance Architecture](#3-compliance-architecture)
4. [View Key System](#4-view-key-system)
5. [Sanctions Screening](#5-sanctions-screening)
6. [Anti-Money Laundering (AML)](#6-anti-money-laundering-aml)
7. [Know Your Customer (KYC) Framework](#7-know-your-customer-kyc-framework)
8. [Institutional Compliance](#8-institutional-compliance)
9. [Tax Reporting](#9-tax-reporting)
10. [Data Privacy (GDPR/CCPA)](#10-data-privacy-gdprccpa)
11. [Governance & Decentralization](#11-governance--decentralization)
12. [Compliance Implementation Roadmap](#12-compliance-implementation-roadmap)
13. [Risk Assessment Matrix](#13-risk-assessment-matrix)

---

## 1. Executive Summary

### 1.1 Why Compliance Matters for a Privacy Protocol

The privacy sector of decentralized finance operates under the most intense regulatory scrutiny of any segment in crypto. The August 2022 OFAC sanctions against Tornado Cash — the first time the U.S. Treasury sanctioned a smart contract address rather than a person or entity — fundamentally changed the legal landscape for privacy protocols. The subsequent arrest and prosecution of Tornado Cash developer Alexey Pertsev in the Netherlands, followed by the indictment of Roman Storm in the United States under money laundering and sanctions evasion charges, established that developers and operators of privacy-enhancing protocols face personal criminal liability for the actions of their users.

These precedents make compliance an existential concern, not an optional feature. A privacy protocol that cannot articulate a credible compliance framework faces three concrete threats:

| Threat | Consequence | Precedent |
|---|---|---|
| OFAC sanctions designation | All U.S. persons prohibited from interacting; frontend DNS seized; RPC providers refuse service | Tornado Cash (Aug 2022) |
| Developer criminal prosecution | Arrest, asset seizure, imprisonment | Roman Storm (Aug 2023), Alexey Pertsev (May 2024 conviction), Samourai Wallet founders (Apr 2024) |
| DeFi integration blacklisting | Stablecoins (USDC, USDT) blocklist vault addresses; CEX exchanges refuse deposits from interacting wallets | Circle froze Tornado Cash-associated USDC |

### 1.2 Design Philosophy: "Privacy Is Not Anonymity"

This protocol's compliance thesis rests on a critical legal distinction:

- **Privacy** is the right to control who sees your financial information and when. It is a fundamental right recognized in the Fourth Amendment (U.S.), Article 8 ECHR (EU), and equivalent provisions globally.
- **Anonymity** is the state of being unidentifiable. While legally protected in some contexts, anonymity in financial transactions is broadly restricted by anti-money laundering frameworks worldwide.

Our design philosophy: **enable privacy (selective disclosure) while preserving the ability to comply with lawful regulatory requirements (auditability on demand).**

The protocol achieves this through:

1. **Default privacy** — All positions are encrypted and unlinkable by default.
2. **Opt-in transparency** — Users can generate view keys that grant read-only access to their transaction history.
3. **No embedded anonymity** — The protocol does not make compliance impossible. Unlike Tornado Cash, there is no design choice that permanently and irrevocably severs the link between a user and their funds.

### 1.3 How This Protocol Differs from Tornado Cash

| Dimension | Tornado Cash | This Protocol |
|---|---|---|
| **Primary function** | Sever the on-chain link between sender and receiver (mixing) | Provide position privacy for DeFi lending operations |
| **Compliance capability** | None — no view keys, no audit mechanism, no way to prove ownership | View keys enable voluntary disclosure; audit trail is cryptographically provable |
| **User identification** | Impossible by design | User can prove ownership of any position via ZK proof of view key knowledge |
| **Fixed denominations** | Yes (0.1, 1, 10, 100 ETH) — designed to maximize mixing | Flexible amounts — denominations serve privacy but are not the sole mechanism |
| **Legitimate use case** | Argued but hard to demonstrate | Clear: institutional position privacy, MEV protection, competitive intelligence shielding |
| **Sanctions screening** | None at any layer | Frontend screening at deposit; relayer screening configurable; on-chain oracle integration available |
| **Governance** | Immutable contracts, no admin | Progressive decentralization with compliance hooks preserved at every phase |
| **Developer control** | Renounced | Maintained through multisig with timelock, enabling emergency response and compliance updates |

### 1.4 Goal

Enable privacy for DeFi lending participants — including regulated institutions — while maintaining the technical capability to:

1. Screen deposits against sanctions lists (OFAC SDN, EU, UN)
2. Provide auditable transaction history to regulators on user consent or lawful order
3. File Suspicious Activity Reports when operating a regulated frontend
4. Support tax reporting for users in all major jurisdictions
5. Comply with the FATF Travel Rule where applicable
6. Satisfy institutional compliance requirements (audit trail, risk management, counterparty assessment)

---

## 2. Regulatory Landscape Analysis

### 2.1 Jurisdiction-by-Jurisdiction Overview

#### 2.1.1 United States

The United States presents the most complex and consequential regulatory environment for privacy protocols.

**FinCEN (Financial Crimes Enforcement Network)**

FinCEN's 2019 guidance on convertible virtual currencies establishes that "a person that provides money transmission services" is a money services business (MSB) subject to BSA registration, AML program requirements, and SAR filing obligations. The critical question is whether a privacy-preserving smart contract constitutes money transmission.

- **Argument for MSB classification:** The protocol accepts value (deposits), holds it (in the PrivacyVault), and makes it available to the depositor or another party (withdrawal to a different address). Under the functional test, this resembles money transmission.
- **Argument against MSB classification:** The protocol is non-custodial — the smart contract holds pooled funds but no single entity controls them. Users retain sole control through their note secrets. FinCEN's 2019 guidance exempts software providers that merely provide "the delivery, communication, or network access services used by a money transmitter." The protocol is analogous to software, not a service.
- **Current risk assessment:** HIGH. Post-Tornado Cash, FinCEN and DOJ have shown willingness to pursue privacy protocol developers regardless of the custodial/non-custodial distinction. The Roman Storm indictment explicitly argues that operating a privacy service constitutes money transmission even when the operator does not custody funds.

**OFAC (Office of Foreign Assets Control)**

OFAC sanctions apply to all U.S. persons and, in some cases, to non-U.S. persons engaging in transactions touching the U.S. financial system. OFAC's designation of Tornado Cash contract addresses in August 2022 was unprecedented. Although the Fifth Circuit ruled in November 2024 that immutable smart contracts are not "property" of a foreign national or entity under IEEPA, the government's position remains that facilitating transactions with sanctioned addresses is prohibited.

Key considerations:
- The protocol MUST screen deposit addresses against the OFAC SDN list.
- Withdrawal addresses are user-controlled and generated client-side; screening at withdrawal is technically feasible at the frontend level.
- The relayer service, if operated by a U.S. entity, must implement sanctions screening.

**SEC (Securities and Exchange Commission)**

If the protocol issues a governance token (the PRIV token discussed in the Tokenomics document as a future consideration), the SEC may classify it as a security under the Howey test. The four-prong Howey test asks whether there is: (1) an investment of money, (2) in a common enterprise, (3) with an expectation of profit, (4) derived from the efforts of others.

Risk mitigation:
- Delay token launch until sufficient decentralization (see Tokenomics Section 7.1).
- Ensure the token has genuine governance utility, not merely speculative value.
- Consider Regulation D/S exemptions if token sales are pursued.

**CFTC (Commodity Futures Trading Commission)**

If the protocol supports lending of assets the CFTC classifies as commodities (ETH, BTC), the lending activity may fall under CFTC jurisdiction as leveraged retail commodity transactions. Risk is currently LOW as pure lending/borrowing is generally not considered derivatives trading, but enforcement posture is evolving.

#### 2.1.2 European Union

**MiCA (Markets in Crypto-Assets Regulation)**

MiCA, effective June 2024 (for stablecoins) and December 2024 (full scope), establishes a comprehensive framework for crypto-asset service providers (CASPs). Privacy protocols are not explicitly addressed, but:

- Any entity operating a frontend, relayer, or other service that interacts with EU users may be classified as a CASP.
- CASPs must be authorized by a national competent authority.
- CASPs must implement AML/CFT measures under AMLD6.
- MiCA Article 76 requires CASPs to implement "adequate policies and procedures" to detect market abuse and suspicious transactions.

**AMLD6 (6th Anti-Money Laundering Directive)**

AMLD6 strengthens AML obligations across the EU and specifically extends the definition of obliged entities. The Transfer of Funds Regulation (TFR) recast, which entered force alongside MiCA, requires that transfers of crypto-assets include originator and beneficiary information (Travel Rule implementation). This is particularly challenging for privacy protocols where the beneficiary address may not be linkable to a known identity.

**GDPR Implications**

The General Data Protection Regulation creates a paradoxical requirement: the protocol must protect user data (GDPR) while also retaining sufficient data for AML compliance. Key tensions:

- Right to erasure (Article 17) conflicts with blockchain immutability.
- Data minimization (Article 5(1)(c)) supports privacy-by-design but conflicts with AML record-keeping requirements.
- The protocol's privacy features are, in one sense, GDPR-compliant by default — they minimize personal data exposure.

#### 2.1.3 United Kingdom

The FCA regulates crypto-assets under the Money Laundering Regulations 2017 (as amended). All crypto-asset businesses operating in the UK must register with the FCA and implement AML/CFT controls. The FCA has taken a conservative approach, rejecting a significant percentage of crypto registrations.

Key requirements:
- Registration as a crypto-asset business.
- AML/KYC controls on any regulated frontend serving UK users.
- The FCA's Financial Promotions regime (effective October 2023) restricts marketing of crypto-assets to UK consumers.

#### 2.1.4 Singapore

The Monetary Authority of Singapore (MAS) regulates digital payment tokens under the Payment Services Act 2019 (PSA). Privacy protocols that facilitate the transfer of digital payment tokens may require a license.

- The PSA's scope covers "digital payment token services," including dealing in or facilitating the exchange of tokens.
- MAS has been relatively pragmatic, focusing on AML/CFT compliance rather than blanket prohibition.
- Singapore's approach to privacy technology is generally more permissive than the U.S. or EU, provided AML controls are in place.

#### 2.1.5 Hong Kong

The SFC and HKMA jointly regulate virtual asset service providers (VASPs) under the Anti-Money Laundering and Counter-Terrorist Financing Ordinance (AMLO). Since June 2023, all VASPs operating in Hong Kong must be licensed.

- The licensing regime requires AML/CFT controls, client asset segregation, and governance standards.
- Hong Kong has expressed openness to DeFi innovation but within a regulated framework.
- Privacy-preserving protocols would likely need to demonstrate compliance capability to obtain a license.

### 2.2 Key Legal Precedents

#### 2.2.1 Tornado Cash (OFAC Sanctions & Developer Prosecution)

**Timeline:**
- August 8, 2022: OFAC designates Tornado Cash smart contract addresses on the SDN list.
- August 10, 2022: Alexey Pertsev arrested in the Netherlands.
- August 23, 2023: Roman Storm and Roman Semenov indicted in the Southern District of New York.
- May 14, 2024: Pertsev convicted by Dutch court of money laundering (3+ years imprisonment).
- November 26, 2024: Fifth Circuit holds that immutable smart contracts are not "property" under IEEPA, partially vacating the OFAC designation.
- 2025: Roman Storm trial proceeds; appeal developments continue.

**Key legal lessons:**

1. **Immutability is not a defense against developer liability.** The Dutch court found that Pertsev's inability to modify the contracts after deployment did not absolve him of responsibility for creating them with knowledge that they would be used for money laundering.

2. **Providing a service vs. writing software.** The prosecution's theory in the Storm case blurs the line between operating a money transmission service and publishing open-source software. The defense argues that code is speech protected by the First Amendment. This distinction remains unresolved and is the most consequential open legal question for privacy protocol developers.

3. **Revenue changes the analysis.** Both Tornado Cash cases emphasize that the developers earned revenue (through a relayer mechanism and governance token). This distinguishes the cases from a pure open-source software publication and strengthens the "service" characterization.

4. **The OFAC designation created collateral damage.** GitHub removed the repository. RPC providers blocked requests. Circle froze USDC in Tornado Cash contracts. USDC holders who had merely interacted with Tornado Cash faced exchange compliance inquiries. This demonstrates that an OFAC designation has cascading effects far beyond the sanctioned addresses themselves.

#### 2.2.2 Roman Storm Case Analysis

The United States v. Roman Storm indictment charges:

1. **Conspiracy to commit money laundering** (18 U.S.C. 1956) — alleging that Storm conspired to launder the proceeds of computer fraud and other crimes through Tornado Cash.
2. **Conspiracy to operate an unlicensed money transmitting business** (18 U.S.C. 1960) — alleging that Tornado Cash is a money transmitting business and Storm operated it without FinCEN registration.
3. **Conspiracy to violate IEEPA** (50 U.S.C. 1705) — alleging sanctions evasion by facilitating transactions by sanctioned persons (including the Lazarus Group).

**Implications for this protocol:**

- The money transmission charge establishes DOJ's position that non-custodial privacy protocols can be money transmitters. If Storm is convicted on this count, it will set a precedent that requires privacy protocol developers to either register as MSBs or demonstrate a clear exemption.
- The sanctions evasion charge creates liability for developers who do not implement sanctions screening, even if the protocol is permissionless. The theory is that the developer had knowledge that sanctioned persons used the service and failed to implement controls.
- The money laundering charge requires proof of knowledge that the protocol was being used to launder criminal proceeds. This is the highest mens rea bar among the three charges.

#### 2.2.3 Samourai Wallet

In April 2024, the founders of Samourai Wallet (a Bitcoin privacy wallet with CoinJoin functionality) were arrested and charged with conspiracy to commit money laundering and operating an unlicensed money transmitting business. Key distinctions from Tornado Cash:

- Samourai Wallet operated a centralized coordinator server for its Whirlpool CoinJoin feature.
- The founders allegedly knew that the wallet was being used to launder proceeds of dark web markets.
- The centralized coordinator created a clear "service operator" that FinCEN could point to as a money transmitter.

**Relevance:** The Samourai case reinforces that operating infrastructure (relayers, coordinators, indexers) that facilitates privacy-preserving transactions creates liability exposure. Our relayer service must be designed with this in mind.

#### 2.2.4 Implications for Privacy Protocol Developers

The combined weight of these precedents creates the following risk matrix for protocol developers:

| Activity | Risk Level | Key Factor |
|---|---|---|
| Writing and publishing open-source privacy protocol code | Medium | First Amendment arguments apply, but not yet tested in this context |
| Deploying privacy smart contracts on a public chain | Medium-High | Deployment implies intent to create a usable service |
| Operating a relayer that submits transactions for users | High | Most analogous to money transmission |
| Operating a frontend that facilitates deposits/withdrawals | High | Service operator under most frameworks |
| Earning revenue from the protocol (fees, tokens) | Very High | Revenue transforms "software" into "service" in prosecutors' framing |
| Implementing sanctions screening and compliance tools | Risk-reducing | Demonstrates good faith and due diligence |

### 2.3 Regulatory Classification Analysis

The fundamental question: **What is this protocol?**

| Classification | Argument For | Argument Against | Implication |
|---|---|---|---|
| **Money Transmitter / MSB** | Accepts deposits, holds value, makes value available to users or third parties | Non-custodial; no single entity controls funds; users retain sole access via note secrets | Must register with FinCEN, implement AML program, file SARs |
| **Financial Intermediary / CASP** | Facilitates lending operations between users and lending protocols; charges fees | Does not match users with counterparties; lending occurs through underlying protocols (Morpho, Curvance) | Must be authorized under MiCA (EU), licensed under PSA (SG), registered under FCA (UK) |
| **Software Tool / Protocol** | Immutable smart contracts on a public blockchain; anyone can interact permissionlessly; no entity controls the contracts | Developers maintain admin keys (initially), operate relayer, earn revenue | No registration required; developers protected by First Amendment (U.S.) or software freedom principles |

**Our working classification:** The protocol itself (smart contracts) is software. The operated services (relayer, frontend, indexer) are ancillary services that may trigger regulatory obligations depending on the jurisdiction and the entity operating them. The compliance framework is designed to enable regulated operation of these services without compromising the protocol's permissionless nature.

### 2.4 Jurisdiction Risk Assessment

| Jurisdiction | Overall Risk | Primary Concern | Recommended Approach |
|---|---|---|---|
| **United States** | HIGH | Money transmission, OFAC sanctions, developer prosecution | Do not operate relayer or frontend from U.S. entity without FinCEN registration and OFAC screening. Consider geographic restrictions on frontend. |
| **European Union** | HIGH | MiCA CASP requirements, AMLD6 AML obligations, Travel Rule | Obtain CASP authorization if operating frontend/relayer for EU users. Implement Travel Rule for transfers above threshold. |
| **United Kingdom** | MEDIUM-HIGH | FCA registration, financial promotions regime | Register with FCA if serving UK users. Restrict marketing until registration is obtained. |
| **Singapore** | MEDIUM | PSA licensing, MAS AML expectations | Apply for major payment institution license if operating in Singapore. MAS engagement is advisable. |
| **Hong Kong** | MEDIUM | VASP licensing under AMLO | Apply for SFC/HKMA license if targeting HK market. Demonstrate compliance capability. |
| **Switzerland** | LOW-MEDIUM | FINMA guidance is pragmatic; foundation-friendly | Strong candidate for legal entity domicile. FINMA has recognized that DeFi protocols may not always require licensing. |
| **Cayman Islands** | LOW | Virtual asset service provider regime is developing | Suitable for foundation structure. CIMA registration may be required. |
| **British Virgin Islands** | LOW | Limited crypto-specific regulation | Suitable for holding company structure. |

---

## 3. Compliance Architecture

### 3.1 Architecture Overview

The compliance layer is designed as an additive module that integrates with the privacy middleware without compromising the base protocol's privacy guarantees. Compliance features are opt-in at the user level and enforceable at the frontend/relayer level.

```
                         COMPLIANCE ARCHITECTURE INTEGRATION
                         ===================================

  ┌─────────────────────────────────────────────────────────────────────────┐
  │                         TIER 3: REGULATED FRONTEND                      │
  │                                                                         │
  │  ┌───────────────┐  ┌───────────────┐  ┌────────────────────────────┐  │
  │  │  KYC Provider  │  │  Sanctions    │  │  Transaction Monitoring    │  │
  │  │  (Persona /    │  │  Screening    │  │  (Chainalysis / TRM Labs) │  │
  │  │   Jumio)       │  │  (OFAC SDN)   │  │                           │  │
  │  └───────┬───────┘  └──────┬────────┘  └────────────┬───────────────┘  │
  │          │                 │                         │                  │
  │          ▼                 ▼                         ▼                  │
  │  ┌────────────────────────────────────────────────────────────────────┐ │
  │  │                    COMPLIANCE GATEWAY API                          │ │
  │  │  - Enforces KYC tier limits                                       │ │
  │  │  - Blocks sanctioned addresses                                    │ │
  │  │  - Flags suspicious activity patterns                             │ │
  │  │  - Issues ZK KYC attestation tokens                               │ │
  │  └───────────────────────────┬────────────────────────────────────────┘ │
  │                              │                                          │
  └──────────────────────────────┼──────────────────────────────────────────┘
                                 │
  ┌──────────────────────────────┼──────────────────────────────────────────┐
  │                         TIER 2: OPT-IN COMPLIANCE                       │
  │                              │                                          │
  │  ┌──────────────────────┐    │    ┌──────────────────────────────────┐  │
  │  │  View Key Registry   │    │    │  Compliance Proof Generator      │  │
  │  │  (ViewKeyRegistry.sol)│   │    │  - ZK proof of view key validity │  │
  │  │  - Register view keys │   │    │  - Scoped disclosure proofs      │  │
  │  │  - Revoke view keys   │   │    │  - Tax report generation         │  │
  │  │  - Delegate access    │   │    │                                  │  │
  │  └──────────┬───────────┘    │    └──────────┬───────────────────────┘  │
  │             │                │               │                          │
  └─────────────┼────────────────┼───────────────┼──────────────────────────┘
                │                │               │
  ┌─────────────┼────────────────┼───────────────┼──────────────────────────┐
  │             ▼         TIER 1: BASE PROTOCOL  ▼                          │
  │                                                                         │
  │  ┌────────────────────────────────────────────────────────────────────┐ │
  │  │                      PRIVACY MIDDLEWARE                            │ │
  │  │                                                                    │ │
  │  │   PrivacyVault  ──►  PositionManager  ──►  ZKVerifier            │ │
  │  │        │                    │                    │                 │ │
  │  │        ▼                    ▼                    ▼                 │ │
  │  │   LendingAdapters    Merkle Tree         Noir Proof Verification │ │
  │  │   (Morpho/Curvance)  (Commitments)       (deposit/borrow/repay/  │ │
  │  │                                           withdraw/liquidate)     │ │
  │  └────────────────────────────────────────────────────────────────────┘ │
  │                                                                         │
  │  Permissionless  ·  No KYC  ·  No sanctions screening at protocol level │
  │  Anyone can interact directly with smart contracts                       │
  │                                                                         │
  └─────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Three Compliance Tiers

#### Tier 1: Base Protocol (Permissionless)

| Attribute | Detail |
|---|---|
| **Access** | Permissionless — any Ethereum address can call smart contract functions |
| **KYC** | None |
| **Sanctions screening** | None at the smart contract level |
| **Privacy level** | Maximum — all operations are ZK-proven and unlinkable |
| **Audit trail** | None — user controls all information disclosure |
| **Who uses this** | Privacy-maximizing users, users in jurisdictions without crypto regulation, developers, researchers |

**Technical implementation:** The base PrivacyVault.sol contract contains no compliance checks. Functions like `deposit()`, `borrow()`, `repay()`, `withdraw()` are public and permissionless. This is a deliberate design choice — the smart contract layer must remain neutral and censorship-resistant to preserve the credible neutrality that distinguishes a protocol from a service.

**Legal rationale:** By keeping the protocol layer permissionless, we separate the "software" (neutral tool) from the "service" (operated frontend/relayer). This separation is the foundation of our legal argument that the protocol is not a money transmitter.

#### Tier 2: Opt-in Compliance (View Keys + Voluntary Disclosure)

| Attribute | Detail |
|---|---|
| **Access** | Same as Tier 1, plus optional view key registration |
| **KYC** | None required, but view keys enable voluntary identity proof |
| **Sanctions screening** | None at this tier, but user can prove non-sanctioned status via ZK credential |
| **Privacy level** | High — privacy is maintained unless user voluntarily shares view key |
| **Audit trail** | Available on demand — user generates view key and shares with auditor |
| **Who uses this** | Users who want privacy by default but need to demonstrate compliance on request (tax reporting, institutional requirements, regulatory inquiry response) |

**Technical implementation:** The ViewKeyRegistry.sol contract (see Section 4) allows users to register view keys on-chain or off-chain. View keys are cryptographic credentials that grant read-only access to a user's position history without enabling fund movement. Users can generate scoped view keys that reveal only specific time ranges, assets, or operation types.

**Legal rationale:** View keys transform the protocol from a "black box" (like Tornado Cash) into a "privacy-preserving financial system with auditability." This is the single most important legal differentiator. When a regulator asks "Can you show us the transaction history?", the answer is "Yes, with the user's cooperation" rather than "It is technically impossible."

#### Tier 3: Regulated Frontend (KYC/AML at Frontend Level)

| Attribute | Detail |
|---|---|
| **Access** | Via a regulated frontend operated by a licensed entity |
| **KYC** | Required — tiered KYC (see Section 7) |
| **Sanctions screening** | Yes — OFAC SDN, EU sanctions, UN sanctions at deposit time |
| **Privacy level** | High on-chain (same ZK proofs), reduced at the operator level (operator has KYC data and can link it to deposit addresses) |
| **Audit trail** | Full — operator maintains off-chain records linking KYC identity to deposit addresses; view keys provide on-chain verification |
| **Who uses this** | Regulated institutions, users in jurisdictions requiring KYC, users who want maximum legal protection |

**Technical implementation:** The regulated frontend wraps the base protocol with a compliance gateway that:

1. Requires KYC verification before allowing deposits.
2. Screens deposit addresses against sanctions lists.
3. Monitors transaction patterns for suspicious activity.
4. Issues ZK KYC attestation credentials (on-chain proof that KYC was completed without revealing identity details).
5. Maintains off-chain records for regulatory reporting.

**Legal rationale:** A Tier 3 frontend operated by a licensed entity satisfies the requirements of most regulatory frameworks (FinCEN MSB registration, MiCA CASP authorization, FCA registration). The entity operating the frontend bears the regulatory obligations, not the protocol itself.

### 3.3 How Compliance Features Are Additive

A critical design principle: **compliance features must be additive, never subtractive.** Adding compliance capabilities must not degrade the privacy of users who do not opt in.

| Compliance Feature | Impact on Non-Participating Users | Mechanism |
|---|---|---|
| View key registration | None — other users' view keys cannot reveal non-participants' data | View keys decrypt only the registering user's notes |
| Frontend KYC | None — KYC data is stored off-chain by the frontend operator; smart contracts are unaware | Protocol contracts have no KYC-related state |
| Sanctions screening | None at protocol level; users interacting directly with contracts bypass screening | Screening occurs at frontend/relayer level only |
| Transaction monitoring | None at protocol level; monitoring uses only publicly available on-chain data | Statistical monitoring, not individual surveillance |
| ZK KYC attestations | None — attestations are voluntary and reveal no information about non-holders | SBTs or ZK credentials are opt-in |

---

## 4. View Key System

### 4.1 Overview

View keys are the cornerstone of the compliance architecture. They provide a cryptographic mechanism for users to selectively disclose their transaction history to auditors, regulators, or counterparties without compromising their on-chain privacy or enabling fund theft.

The design is inspired by Monero's view key system and Zcash's viewing keys, adapted for the lending context where position state (collateral, debt, health factor) must be auditable in addition to simple transfers.

### 4.2 Cryptographic Specification

View keys are derived from the user's master secret key using a hierarchical key derivation scheme:

```
Key Hierarchy:
──────────────

  Master Seed (BIP-39 mnemonic)
       │
       ▼
  Master Secret Key (msk)
  = HKDF-SHA256(seed, "zk-privacy-middleware/master/v1")
       │
       ├──► Spending Key (sk)
       │    = HKDF-SHA256(msk, "spending/v1")
       │    Purpose: Generate nullifiers, authorize fund movements
       │    MUST NEVER be shared
       │
       ├──► Full View Key (fvk)
       │    = HKDF-SHA256(msk, "view-full/v1")
       │    Purpose: Decrypt ALL note metadata for this user
       │    Can be shared with auditor for complete history
       │
       ├──► Incoming View Key (ivk)
       │    = HKDF-SHA256(msk, "view-incoming/v1")
       │    Purpose: Detect and decrypt incoming notes (deposits, repayments)
       │    Cannot see outgoing operations (borrows, withdrawals)
       │
       └──► View Key Derivation Key (vkdk)
            = HKDF-SHA256(msk, "view-derive/v1")
            Purpose: Derive scoped view keys for specific time ranges or assets
```

**Note encryption scheme:**

When a note is created (during deposit, borrow, repay, or withdrawal), the client encrypts the note metadata using the full view key's corresponding public key:

```
Encrypted Note Metadata:
  plaintext = {
    amount: uint256,        // Collateral amount
    debt: uint256,          // Outstanding debt
    asset: address,         // Collateral token
    protocol: uint8,        // Lending protocol identifier
    timestamp: uint64,      // Creation timestamp
    actionType: uint8,      // deposit=0, borrow=1, repay=2, withdraw=3
    actionNonce: uint256    // Action sequence number
  }

  ciphertext = ChaCha20-Poly1305.encrypt(
    key = HKDF-SHA256(fvk, "note-encryption/v1"),
    nonce = first_12_bytes(commitment),
    plaintext = encode(plaintext),
    aad = commitment   // Binds ciphertext to specific note
  )
```

The encrypted note metadata is stored as part of the on-chain event data emitted when a note is created or updated. Anyone can see the ciphertext, but only the holder of the corresponding view key can decrypt it.

### 4.3 View Key Types

#### 4.3.1 Full View Key

| Property | Value |
|---|---|
| **Scope** | All operations for the user, all time, all assets |
| **Can decrypt** | All note metadata (amounts, debts, assets, timestamps, action types) |
| **Cannot do** | Move funds, generate nullifiers, create proofs |
| **Use case** | Full audit by a regulator or tax authority |
| **Risk** | Complete position history exposure; should only be shared under legal obligation or with a trusted auditor |

#### 4.3.2 Scoped View Key

Scoped view keys are derived from the view key derivation key (vkdk) with additional parameters that restrict the scope of decryption:

```
Scoped View Key Derivation:

  scoped_vk = HKDF-SHA256(
    vkdk,
    "scoped/" || start_timestamp || "/" || end_timestamp || "/" || asset_filter
  )
```

| Property | Value |
|---|---|
| **Scope** | Restricted to a specific time range and/or asset type |
| **Can decrypt** | Only notes within the specified scope |
| **Cannot do** | Decrypt notes outside the scope, move funds |
| **Use case** | Annual tax reporting (share key scoped to the tax year); asset-specific audit |
| **Risk** | Limited exposure; recommended for most compliance interactions |

**Example:** A user generates a scoped view key for `2025-01-01 to 2025-12-31, asset=ETH`. An auditor receiving this key can decrypt all ETH-related note metadata from 2025 but cannot see USDC positions or activity from other years.

#### 4.3.3 Institutional View Key

| Property | Value |
|---|---|
| **Scope** | Aggregate reporting across multiple users within an institutional account |
| **Can decrypt** | Aggregate position summaries (total collateral, total debt, net exposure) without revealing individual position details |
| **Cannot do** | Decrypt individual note metadata, move funds |
| **Use case** | Fund manager reporting to LPs; DAO treasury reporting to token holders |
| **Implementation** | Uses a homomorphic aggregation scheme — individual positions are encrypted to the institutional view key, and aggregation is performed on ciphertexts |

### 4.4 Smart Contract Integration: ViewKeyRegistry.sol

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ViewKeyRegistry
/// @notice On-chain registry for view key public keys. Users register their view
///         key public keys so that auditors can discover and verify them. Registration
///         is voluntary — users who do not register can still share view keys off-chain.
/// @dev View keys are Ed25519 public keys (32 bytes). The registry does not store
///      private view keys — those remain with the user.
contract ViewKeyRegistry {

    // =========================================================================
    // Types
    // =========================================================================

    enum ViewKeyType {
        FULL,           // Full view key — sees all operations
        SCOPED,         // Time/asset-scoped view key
        INSTITUTIONAL   // Aggregate reporting key
    }

    struct ViewKeyRegistration {
        bytes32 viewKeyPublicKey;    // Ed25519 public key (compressed)
        ViewKeyType keyType;         // Type of view key
        uint64 validFrom;            // Timestamp: key is valid from (0 = genesis)
        uint64 validUntil;           // Timestamp: key is valid until (0 = forever)
        bytes32 scopeHash;           // Hash of scope parameters (asset filter, etc.)
        bool active;                 // Whether the registration is currently active
        uint64 registeredAt;         // When the key was registered
    }

    // =========================================================================
    // State
    // =========================================================================

    /// @notice Mapping from note commitment to list of registered view keys.
    /// @dev A user registers a view key against a specific note commitment to prove
    ///      they own the note (they must provide a ZK proof of note ownership).
    mapping(bytes32 => ViewKeyRegistration[]) public noteViewKeys;

    /// @notice Mapping from auditor address to list of view keys delegated to them.
    /// @dev Allows auditors to discover which keys have been shared with them.
    mapping(address => bytes32[]) public auditorDelegations;

    /// @notice Reference to the ZK verifier for ownership proofs.
    address public immutable zkVerifier;

    // =========================================================================
    // Events
    // =========================================================================

    event ViewKeyRegistered(
        bytes32 indexed noteCommitment,
        bytes32 viewKeyPublicKey,
        ViewKeyType keyType,
        uint64 validFrom,
        uint64 validUntil
    );

    event ViewKeyRevoked(
        bytes32 indexed noteCommitment,
        bytes32 viewKeyPublicKey
    );

    event ViewKeyDelegated(
        bytes32 indexed noteCommitment,
        bytes32 viewKeyPublicKey,
        address indexed auditor,
        uint64 delegatedAt
    );

    // =========================================================================
    // Errors
    // =========================================================================

    error InvalidOwnershipProof();
    error ViewKeyNotFound();
    error ViewKeyAlreadyRevoked();
    error InvalidTimeRange();

    // =========================================================================
    // Constructor
    // =========================================================================

    constructor(address _zkVerifier) {
        zkVerifier = _zkVerifier;
    }

    // =========================================================================
    // Registration
    // =========================================================================

    /// @notice Register a view key for a note. Requires a ZK proof of note ownership.
    /// @param noteCommitment The commitment of the note to register the view key for.
    /// @param viewKeyPublicKey The Ed25519 public key of the view key.
    /// @param keyType The type of view key being registered.
    /// @param validFrom Start of the validity period (0 for genesis).
    /// @param validUntil End of the validity period (0 for forever).
    /// @param scopeHash Hash of additional scope parameters (0x0 for unscoped).
    /// @param ownershipProof ZK proof that the caller owns the note.
    function registerViewKey(
        bytes32 noteCommitment,
        bytes32 viewKeyPublicKey,
        ViewKeyType keyType,
        uint64 validFrom,
        uint64 validUntil,
        bytes32 scopeHash,
        bytes calldata ownershipProof
    ) external {
        // Validate time range
        if (validUntil != 0 && validUntil <= validFrom) {
            revert InvalidTimeRange();
        }

        // Verify ownership proof
        // The ZK proof demonstrates knowledge of the note's secret key
        // without revealing it. Public inputs: noteCommitment, msg.sender
        bool valid = _verifyOwnershipProof(
            noteCommitment,
            msg.sender,
            ownershipProof
        );
        if (!valid) revert InvalidOwnershipProof();

        // Register the view key
        noteViewKeys[noteCommitment].push(ViewKeyRegistration({
            viewKeyPublicKey: viewKeyPublicKey,
            keyType: keyType,
            validFrom: validFrom,
            validUntil: validUntil,
            scopeHash: scopeHash,
            active: true,
            registeredAt: uint64(block.timestamp)
        }));

        emit ViewKeyRegistered(
            noteCommitment,
            viewKeyPublicKey,
            keyType,
            validFrom,
            validUntil
        );
    }

    /// @notice Revoke a previously registered view key.
    /// @param noteCommitment The note commitment.
    /// @param viewKeyPublicKey The view key to revoke.
    /// @param ownershipProof ZK proof of note ownership.
    function revokeViewKey(
        bytes32 noteCommitment,
        bytes32 viewKeyPublicKey,
        bytes calldata ownershipProof
    ) external {
        bool valid = _verifyOwnershipProof(
            noteCommitment,
            msg.sender,
            ownershipProof
        );
        if (!valid) revert InvalidOwnershipProof();

        ViewKeyRegistration[] storage registrations = noteViewKeys[noteCommitment];
        bool found = false;
        for (uint256 i = 0; i < registrations.length; i++) {
            if (registrations[i].viewKeyPublicKey == viewKeyPublicKey) {
                if (!registrations[i].active) revert ViewKeyAlreadyRevoked();
                registrations[i].active = false;
                found = true;
                break;
            }
        }
        if (!found) revert ViewKeyNotFound();

        emit ViewKeyRevoked(noteCommitment, viewKeyPublicKey);
    }

    /// @notice Delegate a view key to an auditor. Emits an event that the auditor
    ///         can monitor to discover delegated keys.
    /// @param noteCommitment The note commitment.
    /// @param viewKeyPublicKey The view key being delegated.
    /// @param auditor The auditor's Ethereum address.
    /// @param ownershipProof ZK proof of note ownership.
    function delegateViewKey(
        bytes32 noteCommitment,
        bytes32 viewKeyPublicKey,
        address auditor,
        bytes calldata ownershipProof
    ) external {
        bool valid = _verifyOwnershipProof(
            noteCommitment,
            msg.sender,
            ownershipProof
        );
        if (!valid) revert InvalidOwnershipProof();

        auditorDelegations[auditor].push(noteCommitment);

        emit ViewKeyDelegated(
            noteCommitment,
            viewKeyPublicKey,
            auditor,
            uint64(block.timestamp)
        );
    }

    // =========================================================================
    // Queries
    // =========================================================================

    /// @notice Get all view keys registered for a note.
    function getViewKeys(bytes32 noteCommitment)
        external
        view
        returns (ViewKeyRegistration[] memory)
    {
        return noteViewKeys[noteCommitment];
    }

    /// @notice Get all note commitments delegated to an auditor.
    function getAuditorDelegations(address auditor)
        external
        view
        returns (bytes32[] memory)
    {
        return auditorDelegations[auditor];
    }

    // =========================================================================
    // Internal
    // =========================================================================

    function _verifyOwnershipProof(
        bytes32 noteCommitment,
        address caller,
        bytes calldata proof
    ) internal view returns (bool) {
        // Delegate to ZKVerifier contract
        // The proof circuit verifies:
        //   1. Prover knows secretKey such that hash(secretKey) is part of noteCommitment
        //   2. The proof is bound to the caller's address (prevents replay)
        // Public inputs: [noteCommitment, callerAddress]
        (bool success, bytes memory result) = zkVerifier.staticcall(
            abi.encodeWithSignature(
                "verifyOwnershipProof(bytes32,address,bytes)",
                noteCommitment,
                caller,
                proof
            )
        );
        return success && abi.decode(result, (bool));
    }
}
```

### 4.5 How View Keys Interact with ZK Circuits

The view key system requires an additional ZK circuit — the **ownership proof circuit** — that proves a user owns a specific note without revealing the note's secret key or contents:

```
Ownership Proof Circuit (ownership.nr):
───────────────────────────────────────

Private Inputs:
  - secretKey: Field            // User's spending key (NEVER revealed)
  - amount: Field               // Note amount
  - debt: Field                 // Note debt
  - asset: Field                // Asset identifier
  - actionNonce: Field          // Action nonce

Public Inputs:
  - noteCommitment: Field       // The commitment being proven
  - callerAddress: Field        // The Ethereum address making the call (replay protection)

Constraints:
  1. recomputed_commitment = Pedersen(secretKey, amount, debt, asset, actionNonce)
  2. assert(recomputed_commitment == noteCommitment)
  3. assert(callerAddress != 0)  // Prevent null address

Output:
  - Valid proof that the prover knows the preimage of noteCommitment
  - This proves ownership without revealing any position details
```

### 4.6 View Key Client SDK (TypeScript)

```typescript
import { HKDF } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { chacha20poly1305 } from '@noble/ciphers/chacha';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';

// ─────────────────────────────────────────────────────────────
// View Key Derivation
// ─────────────────────────────────────────────────────────────

interface ViewKeyPair {
  privateKey: Uint8Array;  // 32 bytes — used for decryption
  publicKey: Uint8Array;   // 32 bytes — registered on-chain or shared with auditor
}

interface ScopedViewKeyParams {
  startTimestamp: number;  // Unix timestamp (0 = genesis)
  endTimestamp: number;    // Unix timestamp (0 = forever)
  assetFilter: string;     // Token address or "all"
}

/**
 * Derive a full view key from the master secret key.
 */
function deriveFullViewKey(masterSecretKey: Uint8Array): ViewKeyPair {
  const privateKey = HKDF(sha256, masterSecretKey, undefined, 'view-full/v1', 32);
  const publicKey = derivePublicKey(privateKey); // Ed25519 scalar mult
  return { privateKey, publicKey };
}

/**
 * Derive a scoped view key restricted to a time range and/or asset.
 */
function deriveScopedViewKey(
  viewKeyDerivationKey: Uint8Array,
  params: ScopedViewKeyParams
): ViewKeyPair {
  const info = `scoped/${params.startTimestamp}/${params.endTimestamp}/${params.assetFilter}`;
  const privateKey = HKDF(sha256, viewKeyDerivationKey, undefined, info, 32);
  const publicKey = derivePublicKey(privateKey);
  return { privateKey, publicKey };
}

// ─────────────────────────────────────────────────────────────
// Note Metadata Encryption / Decryption
// ─────────────────────────────────────────────────────────────

interface NoteMetadata {
  amount: bigint;
  debt: bigint;
  asset: string;        // Token address
  protocol: number;     // 0=Morpho, 1=Curvance, 2=TownSquare
  timestamp: number;
  actionType: number;   // 0=deposit, 1=borrow, 2=repay, 3=withdraw
  actionNonce: bigint;
}

/**
 * Encrypt note metadata using the view key.
 * The ciphertext is published on-chain as part of the note creation event.
 */
function encryptNoteMetadata(
  metadata: NoteMetadata,
  viewKeyPrivateKey: Uint8Array,
  commitment: Uint8Array
): Uint8Array {
  const encryptionKey = HKDF(sha256, viewKeyPrivateKey, undefined, 'note-encryption/v1', 32);
  const nonce = commitment.slice(0, 12); // First 12 bytes of commitment as nonce
  const plaintext = encodeMetadata(metadata);

  const cipher = chacha20poly1305(encryptionKey, nonce, commitment);
  return cipher.encrypt(plaintext);
}

/**
 * Decrypt note metadata using a view key.
 * Returns null if the key cannot decrypt (wrong key or out-of-scope).
 */
function decryptNoteMetadata(
  ciphertext: Uint8Array,
  viewKeyPrivateKey: Uint8Array,
  commitment: Uint8Array
): NoteMetadata | null {
  try {
    const encryptionKey = HKDF(sha256, viewKeyPrivateKey, undefined, 'note-encryption/v1', 32);
    const nonce = commitment.slice(0, 12);

    const cipher = chacha20poly1305(encryptionKey, nonce, commitment);
    const plaintext = cipher.decrypt(ciphertext);

    return decodeMetadata(plaintext);
  } catch {
    return null; // Decryption failed — wrong key or tampered ciphertext
  }
}

// ─────────────────────────────────────────────────────────────
// Auditor Workflow
// ─────────────────────────────────────────────────────────────

interface AuditReport {
  noteCommitment: string;
  metadata: NoteMetadata;
  decryptedAt: number;
  viewKeyType: 'full' | 'scoped' | 'institutional';
}

/**
 * Auditor uses a shared view key to reconstruct a user's transaction history.
 *
 * @param viewKeyPrivateKey - The view key shared by the user.
 * @param onChainEvents - All NoteCreated/NoteUpdated events from the chain.
 * @returns Array of decrypted note metadata (only the user's notes will decrypt).
 */
async function auditUserHistory(
  viewKeyPrivateKey: Uint8Array,
  onChainEvents: Array<{ commitment: Uint8Array; encryptedMetadata: Uint8Array }>
): Promise<AuditReport[]> {
  const reports: AuditReport[] = [];

  for (const event of onChainEvents) {
    const metadata = decryptNoteMetadata(
      event.encryptedMetadata,
      viewKeyPrivateKey,
      event.commitment
    );

    if (metadata !== null) {
      // This note belongs to the user (decryption succeeded)
      reports.push({
        noteCommitment: bytesToHex(event.commitment),
        metadata,
        decryptedAt: Date.now(),
        viewKeyType: 'full', // or 'scoped' depending on key used
      });
    }
    // If decryption fails, this note belongs to someone else — skip silently
  }

  // Sort by timestamp for chronological history
  reports.sort((a, b) => a.metadata.timestamp - b.metadata.timestamp);

  return reports;
}

// ─────────────────────────────────────────────────────────────
// Helper functions (implementation details)
// ─────────────────────────────────────────────────────────────

function derivePublicKey(privateKey: Uint8Array): Uint8Array {
  // Ed25519 public key derivation (placeholder — use @noble/ed25519 in production)
  // return ed25519.getPublicKey(privateKey);
  return new Uint8Array(32); // Stub
}

function encodeMetadata(m: NoteMetadata): Uint8Array {
  // ABI-encode or use a compact binary format
  const encoder = new TextEncoder();
  return encoder.encode(JSON.stringify({
    amount: m.amount.toString(),
    debt: m.debt.toString(),
    asset: m.asset,
    protocol: m.protocol,
    timestamp: m.timestamp,
    actionType: m.actionType,
    actionNonce: m.actionNonce.toString(),
  }));
}

function decodeMetadata(data: Uint8Array): NoteMetadata {
  const decoder = new TextDecoder();
  const obj = JSON.parse(decoder.decode(data));
  return {
    amount: BigInt(obj.amount),
    debt: BigInt(obj.debt),
    asset: obj.asset,
    protocol: obj.protocol,
    timestamp: obj.timestamp,
    actionType: obj.actionType,
    actionNonce: BigInt(obj.actionNonce),
  };
}
```

---

## 5. Sanctions Screening

### 5.1 Approach

Sanctions screening is the most legally urgent compliance requirement. Failure to screen deposits from OFAC-designated addresses was a central allegation in the Tornado Cash enforcement actions. Our screening strategy must balance three competing objectives:

1. **Legal compliance** — Screen effectively enough to satisfy FinCEN/OFAC/EU expectations.
2. **Decentralization** — Screening should not create a single point of censorship that undermines the protocol's permissionless nature.
3. **Privacy preservation** — Screening must not leak information about users who pass screening.

### 5.2 Screening Options

#### Option A: Frontend-Only Screening (Recommended)

```
Screening Flow (Frontend-Only):
────────────────────────────────

User Wallet ──► Regulated Frontend ──► PrivacyVault (on-chain)
                     │
                     ├─ 1. Check deposit address against OFAC SDN list
                     ├─ 2. Check against Chainalysis KYT API
                     ├─ 3. Check against TRM Labs API
                     ├─ 4. If BLOCKED: reject transaction, log event
                     └─ 5. If CLEAR: proceed to deposit
```

| Property | Value |
|---|---|
| **Where screening happens** | In the frontend application before the deposit transaction is signed |
| **What is screened** | The user's deposit address (the `msg.sender` that calls `deposit()`) |
| **Data source** | OFAC SDN list (updated daily), Chainalysis KYT API, TRM Labs API |
| **Enforcement** | Frontend refuses to construct the deposit transaction if the address is flagged |
| **Bypass** | Users can bypass by interacting directly with the smart contract (Tier 1 access) |
| **Decentralization** | Protocol remains permissionless; multiple frontends can implement different screening policies |

**Advantages:**
- Protocol-level neutrality is preserved.
- Different frontends can implement jurisdiction-appropriate screening (e.g., a U.S.-facing frontend screens against OFAC; an EU-facing frontend screens against EU sanctions lists).
- No on-chain gas cost for screening.
- No false-positive risk at the protocol level (false positives are handled at the frontend, where the user can dispute).

**Disadvantages:**
- Bypassable by direct smart contract interaction.
- Prosecutors may argue that "knowing" screening can be bypassed while still earning protocol revenue demonstrates willful blindness.

**Mitigation for the bypass concern:** The legal argument is that the protocol is neutral infrastructure (like TCP/IP) while the frontend is the regulated service. The frontend operator is responsible for screening its users. Users who bypass the frontend are not the frontend operator's users.

#### Option B: Relayer-Level Screening

```
Screening Flow (Relayer-Level):
────────────────────────────────

User ──► Relayer Service ──► PrivacyVault (on-chain)
              │
              ├─ 1. Extract deposit address from proof public inputs
              ├─ 2. Check against sanctions lists
              ├─ 3. If BLOCKED: refuse to relay, return error
              └─ 4. If CLEAR: submit transaction
```

| Property | Value |
|---|---|
| **Where screening happens** | In the relayer service before submitting the transaction on-chain |
| **What is screened** | For deposits: the deposit address. For other operations: limited (the relayer cannot see the user's identity in ZK-proven operations) |
| **Enforcement** | Relayer refuses to submit transactions involving flagged addresses |
| **Bypass** | Users can self-relay (submit directly from a fresh wallet) |

**Note:** Relayer-level screening is inherently limited for non-deposit operations because the relayer cannot see who is behind a borrow, repay, or withdrawal proof. The only operations the relayer can screen are deposits (where the depositor's address is a public input) and withdrawals (where the recipient address is a public input).

#### Option C: On-Chain Screening (Chainalysis Oracle)

```
Screening Flow (On-Chain):
────────────────────────────────

User ──► PrivacyVault.deposit() ──► Chainalysis Sanctions Oracle
              │                              │
              │  staticcall:                 │
              │  isSanctioned(msg.sender)    │
              │◄─────────────────────────────│
              │                              │
              │  If true: revert             │
              │  If false: proceed           │
```

| Property | Value |
|---|---|
| **Where screening happens** | On-chain, within the `deposit()` function |
| **What is screened** | `msg.sender` (the depositor's address) |
| **Data source** | Chainalysis Sanctions Screening Oracle (on-chain oracle updated periodically) |
| **Enforcement** | Smart contract reverts the deposit if the address is sanctioned |
| **Bypass** | Cannot be bypassed at the contract level (unless the oracle fails) |

**Solidity integration (pseudocode):**

```solidity
interface ISanctionsOracle {
    function isSanctioned(address addr) external view returns (bool);
}

contract PrivacyVaultWithScreening {
    ISanctionsOracle public sanctionsOracle;
    bool public screeningEnabled;

    /// @notice Deposit with optional on-chain sanctions screening.
    function deposit(
        bytes32 commitment,
        uint256 amount,
        address asset,
        bytes calldata proof
    ) external {
        // On-chain sanctions check (if enabled)
        if (screeningEnabled && address(sanctionsOracle) != address(0)) {
            require(
                !sanctionsOracle.isSanctioned(msg.sender),
                "PrivacyVault: depositor is sanctioned"
            );
        }

        // ... remainder of deposit logic ...
    }
}
```

**Advantages:**
- Cannot be bypassed (strongest enforcement).
- Clear legal compliance signal.

**Disadvantages:**
- Creates a centralized dependency (Chainalysis oracle can censor).
- Additional gas cost per deposit.
- False positives block legitimate users at the contract level with no recourse except waiting for oracle updates.
- May not satisfy maximalist decentralization principles.
- The oracle operator becomes a critical trust assumption.

### 5.3 Recommended Approach: Layered Screening

We recommend a **layered approach** that combines Options A and B, with Option C available as a governance-activated feature:

| Layer | Screening Level | Default State | Governance Toggleable |
|---|---|---|---|
| Frontend | Full OFAC + EU + UN screening via Chainalysis/TRM Labs APIs | ON | N/A (frontend operator's decision) |
| Relayer | OFAC SDN screening on deposit and withdrawal addresses | ON | N/A (relayer operator's decision) |
| On-chain | Chainalysis Sanctions Oracle integration | OFF (not deployed initially) | Yes — governance can enable |

### 5.4 Screening Scope

| Operation | What Can Be Screened | Limitation |
|---|---|---|
| **Deposit** | Depositor's address (`msg.sender`) | Address is public; full screening is possible |
| **Borrow** | Recipient address (public input in ZK proof) | Recipient is a fresh address chosen by the user; may not match any sanctions list |
| **Repay** | Repayer's address (if self-relayed) or nothing (if relayed) | Relayed repayments have no visible user address |
| **Withdraw** | Recipient address (public input in ZK proof) | Recipient is user-controlled; can be screened at frontend/relayer |
| **Liquidate** | Liquidator's address | Liquidator is public; can be screened |

### 5.5 Handling False Positives

False positives in sanctions screening are a significant operational concern. Legitimate users may have addresses incorrectly flagged due to:

- Interaction with a contract that was later sanctioned.
- Address reuse from a DEX aggregator that routed through a flagged contract.
- Name similarity matching in off-chain KYC databases.

**False positive resolution process:**

```
False Positive Resolution Flow:
────────────────────────────────

1. User attempts deposit → Frontend rejects as flagged
2. User contacts compliance support (off-chain)
3. Support team reviews:
   a. Check if address is directly on SDN list (true positive → permanent block)
   b. Check if address is flagged by association (analyze interaction depth)
   c. Request Chainalysis/TRM Labs enhanced review
4. If cleared:
   a. Whitelist the address in the frontend screening database
   b. Document the review decision
   c. Allow deposit
5. If confirmed positive:
   a. Maintain block
   b. File SAR if regulatory obligations apply
   c. Refer to law enforcement if required
```

### 5.6 Association Screening

Beyond direct SDN list matches, the screening system should assess **association risk** — the risk that an address has interacted with known sanctioned or illicit addresses:

| Association Level | Definition | Action |
|---|---|---|
| **Direct** | Address is on the OFAC SDN list | Block |
| **1-hop** | Address has directly transacted with a sanctioned address | Flag for enhanced review |
| **2-hop** | Address has transacted with an address that has transacted with a sanctioned address | Monitor (no automatic block) |
| **3-hop+** | More distant association | No action (noise threshold) |

Chainalysis KYT and TRM Labs APIs provide association scoring that quantifies this risk. The frontend should use a configurable threshold:

```
if (sanctionsScore > BLOCK_THRESHOLD) {
    rejectDeposit("Address has direct sanctions exposure");
} else if (sanctionsScore > REVIEW_THRESHOLD) {
    flagForReview("Address has indirect sanctions association");
} else {
    allowDeposit();
}
```

---

## 6. Anti-Money Laundering (AML)

### 6.1 The AML Challenge for Privacy Protocols

Traditional AML monitoring relies on observing transaction flows — following the money from sender to receiver. Privacy protocols fundamentally disrupt this approach by breaking the observable link between senders and receivers. This does not mean AML is impossible, but it requires a different approach: **statistical monitoring of public data** rather than individual transaction tracing.

### 6.2 What Data Is Available for Monitoring

Despite the privacy features, certain data points remain public and can be used for AML monitoring:

| Data Point | Visibility | Source |
|---|---|---|
| Deposit amounts | Public | On-chain event: `NoteCreated(commitment, amount, asset, timestamp)` |
| Deposit addresses | Public | `msg.sender` of the `deposit()` call |
| Withdrawal amounts | Public | On-chain event parameter |
| Withdrawal recipient addresses | Public | Public input in the ZK proof |
| Borrow amounts | Public | Public input in the ZK proof |
| Borrow recipient addresses | Public | Public input in the ZK proof |
| Timing of all operations | Public | Block timestamp |
| Protocol fee amounts | Public | Fee events |
| Total vault TVL | Public | Contract balance |

| Data Point | Private | Reason |
|---|---|---|
| Link between deposit and withdrawal | Private | ZK proof severs the connection |
| Identity of borrower | Private | Relayed through intermediary; nullifier-based |
| Individual position health | Private | Encrypted; only decryptable with view key or liquidation key |
| Repayment source | Private | Can be relayed from fresh address |

### 6.3 Suspicious Activity Patterns

Even with limited visibility, the following patterns can be detected using only public data:

#### Pattern 1: Rapid Deposit-Withdraw Cycles

**Description:** An address deposits funds and a withdrawal to a different address occurs very shortly thereafter, especially if the withdrawal amount closely matches the deposit amount (minus fees).

**Detection:** Monitor for temporal correlation between deposits and withdrawals:

```python
def detect_rapid_cycles(
    deposits: list[dict],
    withdrawals: list[dict],
    time_window_blocks: int = 50,
    amount_tolerance_pct: float = 0.02
) -> list[dict]:
    """
    Flag deposit-withdrawal pairs that occur within a short time window
    with similar amounts. This is a probabilistic indicator — it does not
    prove that the same user performed both operations.
    """
    flags = []
    for deposit in deposits:
        for withdrawal in withdrawals:
            time_diff = abs(withdrawal['block'] - deposit['block'])
            amount_diff_pct = abs(withdrawal['amount'] - deposit['amount']) / deposit['amount']

            if time_diff <= time_window_blocks and amount_diff_pct <= amount_tolerance_pct:
                flags.append({
                    'type': 'RAPID_CYCLE',
                    'deposit': deposit,
                    'withdrawal': withdrawal,
                    'time_diff_blocks': time_diff,
                    'amount_diff_pct': amount_diff_pct,
                    'risk_score': 1.0 - (time_diff / time_window_blocks),
                })
    return flags
```

**Limitation:** This pattern has a high false-positive rate, especially as the anonymity set grows. Two unrelated users may coincidentally deposit and withdraw similar amounts in the same time window.

#### Pattern 2: Large Deposits from Newly Funded Wallets

**Description:** An address with no prior on-chain history suddenly appears with significant funds and immediately deposits into the privacy protocol.

**Detection:** Check the deposit address's on-chain history before the deposit. A newly created address that received funds from a CEX, bridge, or mixer immediately before depositing into the privacy protocol is flagged.

#### Pattern 3: Deposits from Known Mixer Outputs

**Description:** An address that received funds from Tornado Cash, Railgun, or another privacy protocol subsequently deposits into this protocol, potentially "layering" privacy.

**Detection:** Check the transaction history of deposit addresses for interactions with known mixer contracts.

#### Pattern 4: Unusual Denomination Patterns

**Description:** Repeated deposits of identical, non-round amounts (e.g., 7.3291 ETH deposited five times) may indicate structuring or automated laundering.

**Detection:** Statistical analysis of deposit amount distributions.

### 6.4 AML Compliance Without Breaking Privacy

The protocol's AML approach follows the principle of **statistical monitoring vs. individual surveillance:**

| Approach | Description | Privacy Impact |
|---|---|---|
| **Aggregate flow analysis** | Monitor total deposits/withdrawals per time period, flag unusual spikes | None — uses only aggregate public data |
| **Deposit address screening** | Screen all deposit addresses against sanctions/watchlists | Minimal — deposit addresses are already public |
| **Withdrawal address screening** | Screen withdrawal recipient addresses | Minimal — withdrawal addresses are already public |
| **Temporal pattern analysis** | Detect suspicious timing patterns (rapid cycles, regular intervals) | None — uses only public timestamps |
| **Amount pattern analysis** | Detect unusual denomination patterns, structuring | None — uses only public amounts |
| **Network graph analysis** | Map deposit/withdrawal address relationships | None — uses only public address data |

**What we do NOT do:**

- We do not attempt to trace individual users through the privacy layer.
- We do not require users to identify themselves to use the protocol.
- We do not maintain a database linking deposits to withdrawals.
- We do not use the liquidation key or position metadata for AML purposes.

### 6.5 Suspicious Activity Report (SAR) Filing

SAR filing obligations apply to the **frontend operator** (if operating as a registered MSB or licensed CASP), not to the protocol itself. The frontend operator must:

1. **Identify** suspicious activity based on the patterns described above.
2. **Investigate** by reviewing available public data and any KYC information on file (Tier 3 users).
3. **File** a SAR with the appropriate authority (FinCEN in the U.S., national FIU in EU member states) within 30 days of detection.
4. **Maintain records** for 5 years.

**SAR-relevant information the frontend can provide:**

| Information | Available? | Source |
|---|---|---|
| User identity (if KYC'd) | Yes (Tier 3) / No (Tier 1/2) | KYC database |
| Deposit address | Yes | On-chain data |
| Deposit amount and timestamp | Yes | On-chain data |
| IP address at time of deposit | Yes (if logged) | Frontend server logs |
| Withdrawal recipient address | Yes | On-chain data |
| Lending operations (borrow, repay) | Yes (if view key provided) / No (otherwise) | View key decryption |

### 6.6 Travel Rule Implications (FATF Recommendation 16)

The FATF Travel Rule requires that VASPs transmit originator and beneficiary information for crypto-asset transfers above a threshold (currently USD/EUR 1,000 in most implementations). The EU's Transfer of Funds Regulation applies this requirement to all crypto-asset transfers.

**Challenge:** The privacy protocol severs the observable link between originator (depositor) and beneficiary (withdrawal recipient). A Tier 3 frontend can satisfy the Travel Rule for its own users by maintaining off-chain records linking KYC identity to deposit addresses. However, the protocol itself cannot transmit Travel Rule information.

**Approach:**
- Tier 3 frontends maintain Travel Rule compliance for their users.
- Cross-VASP transfers (user deposits via one VASP's frontend, withdraws via another) cannot satisfy the Travel Rule at the protocol level. This is a known limitation.
- Future work: Explore Travel Rule protocol integrations (Notabene, Sygna, OpenVASP) that could layer Travel Rule messaging over the privacy protocol without breaking on-chain privacy.

---

## 7. Know Your Customer (KYC) Framework

### 7.1 Protocol-Level: No KYC

The PrivacyVault smart contract does not implement KYC. Any Ethereum address can call `deposit()`, `borrow()`, `repay()`, `withdraw()`, and `liquidate()` without identity verification. This is a deliberate design decision:

- Permissionless access is a core property of the protocol.
- On-chain KYC would require storing personal data on an immutable blockchain, creating GDPR violations and security risks.
- Protocol-level KYC would make the contracts classifiable as a "service" rather than "software."

### 7.2 Frontend-Level: Optional KYC Tiers

Regulated frontends implement KYC as a gating mechanism for deposit access:

| Tier | Verification Level | Deposit Limit | Cumulative Limit | Requirements |
|---|---|---|---|---|
| **Tier 0** | No KYC | 1 ETH ($3,500 equivalent) per deposit | 5 ETH ($17,500) cumulative | Wallet connection only |
| **Tier 1** | Basic KYC | 100 ETH ($350,000) per deposit | 500 ETH ($1.75M) cumulative | Email verification, government ID, liveness check |
| **Tier 2** | Enhanced KYC | 1,000 ETH ($3.5M) per deposit | Unlimited | Full identity verification, proof of address, source of funds declaration, PEP/sanctions screening |

**Note:** Limits are denominated in ETH equivalents as examples. Actual limits would be set in USD terms and converted at current market prices. Limits are per-frontend — a user could theoretically use multiple frontends to exceed a single frontend's limits, but each frontend operator is responsible only for its own compliance.

### 7.3 KYC Provider Integration

The frontend integrates with third-party KYC providers via API:

| Provider | Capabilities | Integration Method |
|---|---|---|
| **Persona** | Identity verification, document verification, liveness detection, watchlist screening | REST API, embedded verification flow |
| **Jumio** | AI-powered identity verification, biometric authentication | REST API, iframe embed |
| **Synaps** | Crypto-native KYC/AML, wallet screening, ongoing monitoring | REST API, widget |

### 7.4 KYC Data Storage

KYC data is **never** stored on-chain. The data flow is:

```
KYC Data Flow:
──────────────

User ──► KYC Provider (Persona/Jumio) ──► Frontend Backend (encrypted)
                                               │
                                               ├─ Store: encrypted KYC hash
                                               ├─ Store: verification status (pass/fail)
                                               ├─ Store: KYC tier level
                                               ├─ Store: timestamp
                                               │
                                               └─ DO NOT store on-chain
                                                  DO NOT store raw PII unencrypted
                                                  DO NOT share with protocol contracts
```

**Data retention:** KYC records are retained for 5 years after the end of the business relationship, as required by most AML regulations. After 5 years, records are deleted in compliance with GDPR's data minimization principle.

### 7.5 ZK KYC Attestation (Privacy-Preserving On-Chain KYC)

To bridge the gap between off-chain KYC verification and on-chain access control, the system supports **ZK KYC attestations** — on-chain proofs that a user has completed KYC verification without revealing their identity.

**Approach 1: Soulbound Token (SBT)**

```solidity
/// @title KYCAttestation
/// @notice Non-transferable token attesting that the holder has completed KYC
///         with a registered frontend operator. Does NOT contain any PII.
contract KYCAttestation {
    struct Attestation {
        address issuer;         // The frontend operator that verified KYC
        uint8 tier;             // KYC tier (0, 1, or 2)
        uint64 issuedAt;        // Timestamp of verification
        uint64 expiresAt;       // Expiration (requires re-verification)
        bool revoked;           // Issuer can revoke if KYC status changes
    }

    mapping(address => Attestation) public attestations;
    mapping(address => bool) public authorizedIssuers;

    event AttestationIssued(address indexed user, address indexed issuer, uint8 tier);
    event AttestationRevoked(address indexed user, address indexed issuer);

    /// @notice Issue a KYC attestation to a user.
    /// @dev Only callable by authorized frontend operators.
    function issue(address user, uint8 tier, uint64 expiresAt) external {
        require(authorizedIssuers[msg.sender], "Not authorized issuer");
        attestations[user] = Attestation({
            issuer: msg.sender,
            tier: tier,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false
        });
        emit AttestationIssued(user, msg.sender, tier);
    }

    /// @notice Check if a user has a valid KYC attestation at or above a given tier.
    function isVerified(address user, uint8 minTier) external view returns (bool) {
        Attestation memory a = attestations[user];
        return a.tier >= minTier
            && !a.revoked
            && (a.expiresAt == 0 || a.expiresAt > block.timestamp);
    }
}
```

**Approach 2: ZK Credential Proof (Preferred for Maximum Privacy)**

Instead of an on-chain SBT (which links a wallet address to a KYC status), the ZK credential approach allows a user to prove they have been KYC-verified without revealing which wallet was verified:

```
ZK KYC Credential Flow:
─────────────────────────

1. User completes KYC with frontend operator.
2. Frontend operator issues a signed credential:
   credential = {
     user_commitment: hash(user_secret, kyc_tier, expiry),
     issuer_signature: sign(issuerPrivateKey, user_commitment),
     issuer: issuerAddress,
     tier: kycTier,
     expiry: expiryTimestamp
   }

3. User stores credential locally.

4. When depositing through a regulated frontend, user generates a ZK proof:
   Private inputs: user_secret, kyc_tier, expiry, issuer_signature
   Public inputs: issuer_address, min_required_tier, current_timestamp

   Circuit proves:
   a. user_commitment = hash(user_secret, kyc_tier, expiry)
   b. verify(issuer_signature, user_commitment, issuer_address) == true
   c. kyc_tier >= min_required_tier
   d. expiry > current_timestamp

5. The proof demonstrates that the user holds a valid KYC credential issued
   by an authorized issuer, without revealing which credential or which
   wallet address was verified.
```

This approach provides the strongest privacy guarantees: a user can prove KYC compliance without linking their KYC identity to their deposit address or privacy note.

---

## 8. Institutional Compliance

### 8.1 What Institutions Need

Institutional participants (hedge funds, DAOs, family offices, asset managers) require a compliance stack that goes beyond basic sanctions screening:

| Requirement | Why Institutions Need It | How the Protocol Provides It |
|---|---|---|
| **Audit trail** | Fund administrators and auditors must verify all transactions | View keys provide a complete, cryptographically verifiable transaction history |
| **Tax reporting** | Tax obligations in multiple jurisdictions | Transaction history export via view key SDK; integration with tax reporting tools |
| **Real-time position monitoring** | Risk management and NAV calculation | Institutional view keys provide aggregate position data; or full view keys for position-level detail |
| **Counterparty risk assessment** | Understanding protocol risk exposure | Public data: TVL, insurance fund balance, utilization rate, audit reports |
| **Regulatory reporting** | Quarterly and annual regulatory filings | Compliance API provides structured data exports |
| **Segregation of duties** | Different team members have different access levels | Scoped view keys for different roles (trading, risk, compliance, audit) |

### 8.2 Institutional Onboarding Flow

```
Institutional Onboarding:
─────────────────────────

1. INITIAL CONTACT
   - Institution contacts compliance team
   - NDA executed
   - Institution provides: legal entity documentation, authorized signers,
     compliance officer contact, intended use case

2. ENHANCED DUE DILIGENCE (EDD)
   - Entity verification (company registry, UBO identification)
   - Source of funds documentation
   - AML/CFT policy review
   - Sanctions screening (entity + all UBOs)
   - Risk rating assignment (Low / Medium / High)

3. TECHNICAL SETUP
   - Institutional wallet setup (MPC wallet recommended)
   - View key generation and registration
   - Compliance API access provisioned
   - Test transactions on testnet

4. OPERATIONAL LAUNCH
   - Initial deposit (within approved limits)
   - View key shared with institution's auditor
   - Ongoing monitoring established
   - Quarterly compliance review scheduled

5. ONGOING
   - Annual EDD refresh
   - Continuous sanctions monitoring
   - Transaction monitoring via Compliance API
   - Incident reporting procedures
```

### 8.3 Compliance API

The Compliance API provides structured access to transaction data for institutional integrators:

```typescript
// ─────────────────────────────────────────────────────────────
// Compliance API Specification (REST)
// ─────────────────────────────────────────────────────────────

/**
 * GET /api/v1/compliance/positions
 *
 * Returns all positions for a user, decrypted using the provided view key.
 * The view key is passed in the Authorization header (not stored server-side).
 *
 * Headers:
 *   Authorization: Bearer <base64-encoded-view-key>
 *
 * Response:
 */
interface PositionResponse {
  positions: Array<{
    noteCommitment: string;
    asset: string;
    collateralAmount: string;    // Wei
    debtAmount: string;          // Wei
    healthFactor: number;        // Computed from current oracle prices
    protocol: string;            // "morpho" | "curvance" | "townsquare"
    createdAt: number;           // Unix timestamp
    lastUpdatedAt: number;
    status: 'active' | 'liquidated' | 'closed';
  }>;
  aggregates: {
    totalCollateralUsd: string;
    totalDebtUsd: string;
    netExposureUsd: string;
    weightedAvgHealthFactor: number;
  };
}

/**
 * GET /api/v1/compliance/transactions
 *
 * Returns a chronological list of all transactions for a user.
 *
 * Query Parameters:
 *   from: ISO 8601 timestamp (optional)
 *   to: ISO 8601 timestamp (optional)
 *   type: "deposit" | "borrow" | "repay" | "withdraw" | "liquidation" (optional)
 *   asset: Token address (optional)
 *
 * Headers:
 *   Authorization: Bearer <base64-encoded-view-key>
 */
interface TransactionHistoryResponse {
  transactions: Array<{
    txHash: string;
    blockNumber: number;
    timestamp: number;
    type: 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'liquidation';
    asset: string;
    amount: string;
    debtChange: string;          // Positive = borrow, negative = repay
    feePaid: string;             // Protocol fee + relayer fee
    recipient?: string;          // For borrows and withdrawals
    noteCommitmentBefore: string;
    noteCommitmentAfter: string;
  }>;
  pagination: {
    total: number;
    offset: number;
    limit: number;
  };
}

/**
 * GET /api/v1/compliance/tax-report
 *
 * Generates a tax report for a specified period.
 *
 * Query Parameters:
 *   year: Tax year (e.g., 2025)
 *   jurisdiction: ISO 3166-1 alpha-2 country code (e.g., "US", "GB", "DE")
 *   format: "json" | "csv" | "koinly" | "cointracker" | "tokentax"
 */
interface TaxReportResponse {
  taxYear: number;
  jurisdiction: string;
  events: Array<{
    date: string;              // ISO 8601
    type: 'interest_income' | 'capital_gain' | 'capital_loss' | 'fee_expense';
    asset: string;
    amount: string;
    costBasis?: string;        // For capital gains
    proceeds?: string;         // For capital gains
    gainLoss?: string;         // Proceeds - cost basis
    description: string;
  }>;
  summary: {
    totalInterestIncome: string;
    totalCapitalGains: string;
    totalCapitalLosses: string;
    totalFeeExpenses: string;
    netTaxableIncome: string;
  };
}
```

### 8.4 SOC 2 / ISO 27001 Considerations

Institutional users often require that service providers maintain recognized security certifications:

| Certification | Scope | Applicability |
|---|---|---|
| **SOC 2 Type II** | Controls over security, availability, processing integrity, confidentiality, privacy | Applicable to the relayer service, indexer service, and frontend infrastructure. NOT applicable to the smart contracts (which are publicly verifiable). |
| **ISO 27001** | Information security management system (ISMS) | Applicable to the operating entity's information security practices. |

**Recommendation:** Pursue SOC 2 Type II certification for the relayer and indexer infrastructure once the protocol reaches $10M+ TVL and institutional demand materializes. The certification scope should cover:

- Relayer key management
- Server infrastructure security
- Incident response procedures
- Data handling practices
- Change management processes

### 8.5 MPC Wallet Integration

Institutional users typically custody assets in MPC (Multi-Party Computation) wallets such as Fireblocks, Copper, or Qredo. The protocol must support deposits and view key operations from MPC wallets:

| MPC Wallet Provider | Integration Method | Status |
|---|---|---|
| **Fireblocks** | Fireblocks API for transaction signing; custom raw transaction support | Planned |
| **Copper ClearLoop** | Standard EVM transaction signing | Compatible |
| **Qredo** | API-based signing; WalletConnect integration | Compatible |

**Key consideration:** MPC wallets require that all transaction parameters be deterministic and verifiable before signing. The ZK proof generation must happen before the MPC signing ceremony. This is compatible with the current architecture because proofs are generated client-side before transaction submission.

---

## 9. Tax Reporting

### 9.1 Tax Event Classification

| Event | Taxable? | Classification | Notes |
|---|---|---|---|
| **Deposit** | No | Not a taxable event | Moving own funds into a smart contract is not a disposition |
| **Borrow** | No | Not a taxable event | Receiving a loan is not income; creates a liability |
| **Interest accrual** | Yes | Ordinary income | Interest earned on supplied collateral is taxable as it accrues (U.S.) or when received (UK) |
| **Repayment (principal)** | No | Not a taxable event | Repaying a loan principal is not a disposition |
| **Repayment (interest)** | No | Not a taxable event | Paying interest may be deductible as an expense (jurisdiction-dependent) |
| **Withdrawal (same asset, same price)** | No | Not a taxable event | Recovering own funds at the same price basis |
| **Withdrawal (asset price changed)** | Depends | Capital gain/loss | If the collateral token's price changed between deposit and withdrawal, the difference may be a capital gain or loss. Treatment varies by jurisdiction. |
| **Liquidation** | Yes | Forced sale (capital gain/loss) | The liquidated collateral is treated as sold at the liquidation price. The difference between the cost basis and liquidation price is a capital gain or loss. |
| **Protocol fees paid** | Depends | May be deductible | Fees paid for DeFi operations may be deductible as investment expenses (varies by jurisdiction) |
| **Governance token receipt** | Yes (most jurisdictions) | Ordinary income | If the protocol distributes PRIV tokens (airdrop or yield), the fair market value at receipt is taxable income |

### 9.2 Jurisdiction-Specific Notes

| Jurisdiction | Key Tax Consideration |
|---|---|
| **United States** | IRS treats crypto as property. Every disposition (including crypto-to-crypto swaps) is a taxable event. Staking/lending income is ordinary income. Cost basis methods: FIFO, LIFO, specific identification. |
| **United Kingdom** | HMRC treats crypto as assets subject to capital gains tax. Annual exempt amount applies. DeFi lending income may be treated as miscellaneous income. |
| **Germany** | Private sale exemption: gains from crypto held for >1 year are tax-free if total annual gains are below EUR 1,000. DeFi lending income is subject to income tax. |
| **Singapore** | No capital gains tax on crypto. Trading income (if considered business income) is taxable. Interest income from lending is generally taxable. |

### 9.3 Tax Reporting Tools Integration

The Compliance API (Section 8.3) supports export to major tax reporting tools:

| Tool | Export Format | Integration Method |
|---|---|---|
| **Koinly** | CSV (Koinly Universal Format) | Direct API export or manual CSV upload |
| **CoinTracker** | CSV | Direct API export or CSV upload |
| **TokenTax** | CSV | CSV upload |
| **CoinLedger** | CSV | CSV upload |

**Export flow:**

```
User generates view key → Compliance API decrypts transaction history
→ API converts to tax tool format → User downloads/imports into tax software
→ Tax software computes capital gains, income, deductions
→ User files tax return
```

### 9.4 Tax Reporting API Specification

```typescript
/**
 * POST /api/v1/tax/generate-report
 *
 * Generate a tax report for the authenticated user.
 *
 * Request Body:
 */
interface TaxReportRequest {
  viewKey: string;                  // Base64-encoded view key
  taxYear: number;                  // e.g., 2025
  jurisdiction: string;             // ISO 3166-1 alpha-2 (e.g., "US")
  costBasisMethod: 'fifo' | 'lifo' | 'hifo' | 'specific';
  outputFormat: 'json' | 'csv' | 'koinly_csv' | 'cointracker_csv';
  includeUnrealized: boolean;       // Include unrealized gains for open positions
  fiatCurrency: string;             // e.g., "USD", "EUR", "GBP"
}

/**
 * Response: TaxReportResponse (see Section 8.3)
 *
 * The report includes all taxable events for the specified year,
 * computed cost basis using the selected method, and a summary
 * of total income, gains, losses, and deductions.
 */
```

---

## 10. Data Privacy (GDPR/CCPA)

### 10.1 Personal Data Processing Inventory

| System Component | Personal Data Processed | Legal Basis (GDPR) | Retention Period |
|---|---|---|---|
| **Smart contracts (on-chain)** | Deposit addresses (public keys), note commitments, encrypted note metadata | Legitimate interest (blockchain operation) | Permanent (blockchain immutability) |
| **Relayer service** | IP addresses, request timestamps, proof data | Legitimate interest (service provision) | 30 days (then deleted) |
| **Indexer service** | On-chain event data (public), user query patterns | Legitimate interest (service provision) | Event data: permanent. Query logs: 7 days. |
| **Frontend** | IP addresses, browser fingerprints, cookies, analytics data | Consent (for cookies/analytics) | Per cookie consent policy |
| **KYC data (Tier 3 only)** | Full name, date of birth, government ID, address, photograph | Legal obligation (AML compliance) | 5 years after end of relationship |

### 10.2 Data Controller vs. Data Processor Analysis

| Entity | Role | Rationale |
|---|---|---|
| **Protocol (smart contracts)** | Neither controller nor processor | Smart contracts are autonomous code on a public blockchain; no natural or legal person "processes" data through them in the GDPR sense. This is a contested legal question. |
| **Frontend operator** | Data controller | Determines the purposes and means of processing (KYC, analytics, sanctions screening) |
| **Relayer operator** | Data processor | Processes data (IP addresses, proofs) on behalf of users for the purpose of transaction submission |
| **KYC provider (Persona, Jumio)** | Data processor | Processes identity data on behalf of the frontend operator |
| **Analytics provider (if used)** | Data processor | Processes behavioral data on behalf of the frontend operator |

### 10.3 GDPR Compliance Measures

#### Right to Erasure (Article 17) vs. Blockchain Immutability

The right to be forgotten is one of the most challenging GDPR requirements for blockchain systems. On-chain data (deposit addresses, note commitments, encrypted metadata) cannot be deleted from the blockchain.

**Approach:**

1. **Minimize on-chain personal data.** Deposit addresses are pseudonymous. Note commitments are cryptographic hashes that do not contain personal data in isolation. Encrypted note metadata can only be linked to a person if the view key is known.

2. **Off-chain data is deletable.** KYC records, IP logs, analytics data — all off-chain data can be deleted upon request, subject to legal retention requirements.

3. **The "reasonable efforts" argument.** GDPR Article 17(1) requires controllers to erase personal data "without undue delay." Article 17(3)(b) provides an exemption for processing necessary for "compliance with a legal obligation." AML record retention requirements (5 years) override the right to erasure for KYC data during the retention period.

4. **Anonymization through privacy design.** The protocol's ZK proofs effectively anonymize on-chain activity — after deposit, the user's identity is not linkable to their operations. This aligns with GDPR's preference for anonymization and pseudonymization.

#### Data Protection Impact Assessment (DPIA) Outline

A DPIA is required under Article 35 when processing is likely to result in a high risk to individuals' rights and freedoms. The following outline should be completed before launch:

```
DPIA Outline:
─────────────

1. DESCRIPTION OF PROCESSING
   - Nature: Privacy-preserving DeFi lending middleware
   - Scope: Global users, various asset types, lending operations
   - Context: Blockchain-based, on-chain and off-chain components
   - Purpose: Enable private lending operations while maintaining compliance

2. NECESSITY AND PROPORTIONALITY
   - Lawful basis for each processing activity (see Section 10.1)
   - Data minimization measures (ZK proofs, encrypted metadata)
   - Storage limitation (retention periods defined)
   - Purpose limitation (data used only for stated purposes)

3. RISK ASSESSMENT
   - Risk to data subjects from on-chain permanent storage
   - Risk from potential view key compromise
   - Risk from relayer IP logging
   - Risk from KYC data breach
   - Risk from regulatory compulsion to disclose

4. MITIGATION MEASURES
   - ZK proofs minimize on-chain personal data exposure
   - Encrypted note metadata requires view key for decryption
   - Relayer implements no-log policy with 30-day maximum retention
   - KYC data encrypted at rest and in transit
   - Access controls and audit logging for all personal data access

5. CONSULTATION
   - DPO review required
   - Consider consultation with supervisory authority if residual
     risk remains high
```

### 10.4 CCPA Compliance (California)

The California Consumer Privacy Act applies if the operating entity does business in California and meets the revenue/data thresholds. Key requirements:

| CCPA Right | Implementation |
|---|---|
| Right to know | Privacy policy discloses categories of personal information collected |
| Right to delete | Off-chain data deletion upon request (subject to exemptions) |
| Right to opt-out of sale | No personal data is sold; "Do Not Sell" link provided as a precaution |
| Right to non-discrimination | No service degradation for users who exercise privacy rights |

### 10.5 Privacy Policy Requirements

Every frontend must publish a privacy policy covering:

1. Identity of the data controller.
2. Categories of personal data collected.
3. Purposes of processing and legal basis.
4. Recipients of personal data (KYC providers, analytics providers, law enforcement upon lawful request).
5. International data transfers and safeguards.
6. Retention periods.
7. Data subject rights (access, rectification, erasure, portability, objection).
8. Contact information for the Data Protection Officer (DPO).
9. Right to lodge a complaint with a supervisory authority.

---

## 11. Governance & Decentralization

### 11.1 Decentralization as Compliance Strategy

A common misconception is that decentralization and compliance are mutually exclusive. In reality, progressive decentralization is a compliance strategy:

| Centralized Risk | How Decentralization Mitigates It |
|---|---|
| Single entity can be compelled to freeze funds | Multisig governance distributes control; immutable contracts cannot be paused without consensus |
| Single entity can be sued/shut down | DAO structure distributes liability; protocol continues without any single entity |
| Single entity has custody of user funds | Smart contracts are non-custodial; no entity holds private keys to user funds |
| Single entity can be forced to add backdoors | Timelocked governance ensures transparency; community can fork before malicious changes take effect |

However, decentralization does NOT mean:
- The protocol cannot comply with regulations.
- Developers are immune from prosecution.
- No one is responsible for the protocol's impact.

The key insight: **decentralization distributes control, not responsibility.** The compliance framework is designed so that compliance obligations attach to the entities operating services (frontends, relayers) rather than to the protocol itself.

### 11.2 Progressive Decentralization Roadmap

| Phase | Timeline | Governance Model | Admin Capabilities | Compliance Impact |
|---|---|---|---|---|
| **Phase 1: Team Control** | Months 0-3 | Single admin key (team lead) | Full: pause, upgrade, change parameters, register adapters | Maximum flexibility for bug fixes and compliance changes. Highest centralization risk. |
| **Phase 2: Multisig** | Months 3-6 | 3-of-5 Gnosis Safe (2 team, 2 advisors, 1 community) | Same as Phase 1 but requires 3 signers | Reduced single-point-of-failure. Compliance changes require consensus. |
| **Phase 3: Expanded Multisig** | Months 6-12 | 5-of-9 Gnosis Safe (3 team, 3 community, 2 advisors, 1 security council) | Reduced: no emergency single-signer actions; 48-hour timelock on all parameter changes | Compliance changes are transparent and timelocked. Community can observe and react. |
| **Phase 4: DAO Governance** | Months 12-24 | Token-based governance (if PRIV token launched) or optimistic governance with multisig veto | Governance proposals with 7-day voting period + 48-hour timelock | Compliance decisions are community-driven. Frontend operators maintain independent compliance obligations. |
| **Phase 5: Immutable Core** | 24+ months | Core contracts are immutable; only adapter registry and fee parameters are governable | Cannot upgrade core contracts; can only add new adapters, change fee parameters, and manage the relayer registry | Maximum decentralization. Compliance hooks are permanent features (view key registry, optional screening oracle). Protocol cannot be censored or modified. |

### 11.3 Legal Entity Structure Options

| Structure | Jurisdiction | Advantages | Disadvantages | Recommended For |
|---|---|---|---|---|
| **Swiss Foundation (Stiftung)** | Switzerland | Strong legal framework for crypto foundations; FINMA is pragmatic; recognized globally | Expensive to establish ($200K+); ongoing regulatory compliance; limited flexibility | Long-term protocol stewardship; grant distribution |
| **Cayman Islands Foundation Company** | Cayman Islands | No income tax; well-established for crypto; directors have fiduciary duty to the foundation's purpose | Increasing regulatory scrutiny (CIMA); may face reputational concerns | Token issuance; treasury management |
| **DAO LLC (Wyoming)** | United States (Wyoming) | Legal recognition of DAOs; limited liability for members; on-chain governance recognized | Untested in litigation; Wyoming law may not be respected in other states; U.S. tax obligations | U.S.-facing operations; regulatory engagement |
| **Marshall Islands DAO LLC** | Marshall Islands | Progressive DAO legislation (passed 2022); low cost; explicitly supports decentralized governance | Very new regime; limited case law; reputational concerns | Non-U.S. operations seeking DAO legal wrapper |
| **No Legal Entity** | N/A | Maximum decentralization; no single entity to sue or regulate | Developers face personal liability; no entity to hold assets, enter contracts, or engage with regulators; cannot obtain insurance or certifications | Not recommended for a protocol earning revenue |

**Recommendation:** Establish a Swiss Foundation or Cayman Foundation Company as the primary legal entity for protocol stewardship. This entity holds the treasury multisig, engages auditors, and coordinates development. A separate operating entity (e.g., a Singapore Pte. Ltd. or UK Ltd.) operates the regulated frontend and relayer, bearing the regulatory obligations for those services.

### 11.4 Legal Opinion Requirements

Before launch, the following legal opinions should be obtained:

| Opinion | Purpose | Jurisdiction |
|---|---|---|
| **Regulatory classification** | Determine whether the protocol/services are regulated activities in target jurisdictions | U.S., EU (key market), Singapore |
| **Token opinion** (if applicable) | Determine whether the PRIV token is a security | U.S. (Howey test), Singapore (Securities and Futures Act) |
| **Sanctions compliance** | Confirm that the screening approach satisfies OFAC obligations | U.S. |
| **Data protection** | Confirm GDPR compliance of the data processing approach | EU (lead supervisory authority) |
| **Smart contract legal status** | Analyze the legal status of the smart contracts — are they property? Services? Software? | U.S. (in light of Fifth Circuit Tornado Cash ruling) |

### 11.5 Insurance and Liability

| Insurance Type | Coverage | Availability |
|---|---|---|
| **Directors & Officers (D&O)** | Covers legal defense costs and settlements for foundation directors/officers | Available from specialist crypto insurers (Evertas, Nexus Mutual for smart contract risk) |
| **Professional Indemnity** | Covers claims arising from professional advice or services | Available for the frontend operating entity |
| **Cyber Insurance** | Covers losses from hacks, exploits, and data breaches | Limited availability for DeFi protocols; high premiums |
| **Smart Contract Cover** | Covers user losses from smart contract exploits | Available from Nexus Mutual, InsurAce (protocol must undergo their risk assessment) |

---

## 12. Compliance Implementation Roadmap

### 12.1 Pre-Launch Compliance Checklist

| Item | Status | Priority | Owner |
|---|---|---|---|
| Engage legal counsel (U.S., EU, Singapore) | Not started | Critical | Founders |
| Obtain regulatory classification opinion | Not started | Critical | Legal counsel |
| Establish legal entity (Foundation) | Not started | High | Founders + Legal |
| Implement OFAC SDN screening in frontend | Not started | Critical | Frontend team |
| Integrate Chainalysis/TRM Labs API | Not started | Critical | Backend team |
| Implement view key derivation in client SDK | Not started | High | Client team |
| Deploy ViewKeyRegistry.sol | Not started | High | Smart contract team |
| Implement ownership proof circuit (ownership.nr) | Not started | High | ZK team |
| Write privacy policy for frontend | Not started | High | Legal + Frontend |
| Conduct DPIA | Not started | Medium | Legal + DPO |
| Implement KYC integration (Persona/Jumio) | Not started | Medium | Backend team |
| Implement relayer no-log policy | Not started | Medium | Infra team |
| Set up compliance monitoring dashboard | Not started | Medium | Backend team |
| Establish SAR filing procedures | Not started | Medium | Compliance officer |
| Obtain D&O insurance | Not started | Medium | Founders + Legal |

### 12.2 Phase 1: Launch (Months 0-3)

**Compliance features required at launch:**

| Feature | Description |
|---|---|
| Frontend sanctions screening | OFAC SDN + EU sanctions list screening on all deposit addresses via Chainalysis API |
| Relayer sanctions screening | SDN list check on deposit and withdrawal addresses |
| View key SDK (alpha) | Users can generate and export full view keys; scoped view keys in development |
| Privacy policy | Published on frontend |
| Terms of Service | Clear disclaimers, jurisdiction restrictions, user responsibilities |
| Geographic restrictions | Block access from U.S., EU (if no CASP license), and sanctioned jurisdictions (Iran, North Korea, Cuba, etc.) via IP geolocation |
| Deposit limits | $100K maximum per deposit; $500K cumulative per address (without KYC) |

### 12.3 Phase 2: Growth (Months 3-12)

**Compliance features to add as TVL grows:**

| Feature | Description | Trigger |
|---|---|---|
| KYC integration (Tier 1) | Basic KYC via Persona/Jumio | TVL reaches $1M or regulatory engagement begins |
| Scoped view keys | Time-bounded and asset-scoped view keys | Institutional interest materializes |
| Compliance API v1 | Position and transaction history endpoints | Institutional onboarding requests |
| Tax reporting export | CSV export in Koinly/CoinTracker format | User demand; tax season |
| SAR filing process | Documented procedures for the frontend operator | FinCEN registration completed |
| DPIA completion | Full Data Protection Impact Assessment | GDPR compliance requirement |
| ZK KYC attestation | Privacy-preserving KYC credential system | Institutional demand |

### 12.4 Phase 3: Scale (Months 12-24)

**Full institutional compliance:**

| Feature | Description | Trigger |
|---|---|---|
| Enhanced KYC (Tier 2) | Full identity verification, source of funds, PEP screening | TVL reaches $50M+ or institutional AUM exceeds $10M |
| Compliance API v2 | Full tax reporting, position monitoring, aggregate reporting | Institutional partnership agreements |
| Institutional view keys | Aggregate reporting for fund managers | Fund manager onboarding |
| SOC 2 Type II | Security certification for relayer/indexer infrastructure | Institutional requirement |
| Travel Rule integration | Notabene/Sygna integration for cross-VASP transfers | EU regulatory requirement |
| On-chain screening oracle | Chainalysis oracle integration (governance-activated) | Regulatory requirement or community governance decision |
| Multi-jurisdiction licensing | CASP authorization (EU), FCA registration (UK), MAS license (Singapore) | Geographic expansion |

### 12.5 Legal Counsel Engagement Plan

| Phase | Counsel Needed | Estimated Cost | Timeline |
|---|---|---|---|
| **Pre-launch** | U.S. crypto regulatory counsel | $50,000 - $100,000 | 3-6 months before launch |
| **Pre-launch** | EU/GDPR counsel | $30,000 - $60,000 | 3-6 months before launch |
| **Pre-launch** | Foundation formation (Swiss or Cayman) | $50,000 - $200,000 | 2-4 months before launch |
| **Launch** | Ongoing regulatory monitoring | $10,000 - $20,000/month | Continuous |
| **Growth** | MiCA CASP authorization | $100,000 - $300,000 | 6-12 months |
| **Growth** | FinCEN MSB registration | $20,000 - $50,000 | 3-6 months |
| **Scale** | Multi-jurisdiction licensing | $200,000 - $500,000 | 12-24 months |

### 12.6 Regulatory Engagement Strategy

**Proactive approach (recommended):**

Rather than waiting for regulators to contact us, we recommend proactive engagement:

1. **FinCEN:** Submit a no-action letter request or seek informal guidance on whether the protocol's architecture qualifies for the software exemption from MSB registration.
2. **OFAC:** Engage with OFAC's Compliance Hotline to confirm that frontend-level sanctions screening satisfies obligations.
3. **EU National Competent Authorities:** Begin the CASP authorization process proactively in a favorable jurisdiction (e.g., France AMF, Germany BaFin, or Lithuania Bank of Lithuania).
4. **MAS:** Engage MAS's FinTech Innovation Lab for early-stage regulatory feedback.
5. **Industry groups:** Join the Blockchain Association, DeFi Education Fund, and Crypto Council for Innovation to stay informed on regulatory developments and contribute to policy discussions.

### 12.7 Compliance Budget Estimation

| Phase | Annual Budget | Major Cost Items |
|---|---|---|
| **Pre-launch** | $200,000 - $400,000 | Legal opinions, entity formation, KYC/sanctions API setup |
| **Launch (Year 1)** | $300,000 - $600,000 | Ongoing legal counsel, Chainalysis/TRM Labs subscription ($50K-$100K/year), KYC provider fees, compliance staff (1 FTE) |
| **Growth (Year 2)** | $500,000 - $1,000,000 | Multi-jurisdiction licensing, SOC 2 audit ($50K-$100K), additional compliance staff (2 FTE), enhanced monitoring tools |
| **Scale (Year 3+)** | $1,000,000 - $2,000,000 | Full compliance team (3-5 FTE), global licensing, insurance premiums, ongoing legal counsel, regulatory filings |

---

## 13. Risk Assessment Matrix

### 13.1 Legal Risk by Feature

| Feature | Risk Level | Key Risk | Mitigation |
|---|---|---|---|
| **Deposit** | MEDIUM | Deposit address is public; can be screened. Risk is that an unscreened sanctioned address deposits. | Frontend + relayer screening. On-chain oracle as fallback. |
| **Borrow** | LOW-MEDIUM | Borrowed funds go to a fresh address chosen by the user. The lending operation itself is not inherently risky. | View keys allow the user to prove the borrow was legitimate. |
| **Repay** | LOW | Repayment reduces debt. No funds leave the protocol. | Minimal legal risk. |
| **Withdraw** | MEDIUM-HIGH | Withdrawal sends funds to a user-specified address. If the recipient is a sanctioned address or is associated with illicit activity, the protocol facilitated the transfer. | Frontend screening of withdrawal addresses. Relayer can screen withdrawal recipients. |
| **Liquidation** | LOW | Liquidation is a protocol-health mechanism. The liquidator is public and can be screened. | Screen liquidator addresses. |
| **View key registration** | LOW | Compliance-enhancing feature. No additional legal risk. | N/A |
| **Governance token (future)** | HIGH | Securities classification risk under Howey test. | Delay launch; ensure genuine utility; seek legal opinion; consider Regulation D/S. |
| **Relayer operation** | HIGH | Most analogous to money transmission. Relayer operator has strongest nexus to "service provider" classification. | Register as MSB (if U.S.) or obtain appropriate license. Alternatively, decentralize relayer network. |
| **Frontend operation** | HIGH | Service provider that facilitates access to the protocol. Clearest regulatory nexus. | Operate through licensed entity. Implement full KYC/AML program. |

### 13.2 Jurisdictional Risk Heat Map

```
                    Deposit     Borrow      Withdraw    Liquidate   Relayer     Frontend
                    ─────────   ─────────   ─────────   ─────────   ─────────   ─────────
United States       ██████░░    ████░░░░    ████████    ██░░░░░░    ████████    ████████
European Union      █████░░░    ███░░░░░    ██████░░    ██░░░░░░    ██████░░    ████████
United Kingdom      █████░░░    ███░░░░░    █████░░░    ██░░░░░░    █████░░░    ██████░░
Singapore           ████░░░░    ██░░░░░░    ████░░░░    █░░░░░░░    ████░░░░    █████░░░
Hong Kong           ████░░░░    ██░░░░░░    ████░░░░    █░░░░░░░    ████░░░░    █████░░░
Switzerland         ███░░░░░    █░░░░░░░    ███░░░░░    █░░░░░░░    ███░░░░░    ███░░░░░

Legend: █ = Risk level (more blocks = higher risk)    ░ = Low/no risk
```

### 13.3 Mitigation Strategies Summary

| Risk Category | Strategy | Implementation |
|---|---|---|
| **OFAC sanctions violation** | Multi-layer screening (frontend + relayer + optional on-chain oracle) | Chainalysis/TRM Labs API integration; automated blocking |
| **Money transmission classification** | Separate protocol (software) from services (frontend/relayer); operate services through licensed entity | Foundation for protocol; operating company for services |
| **Developer prosecution** | Demonstrate good faith compliance efforts; implement screening; maintain compliance documentation; engage legal counsel | This document; legal opinions; proactive regulatory engagement |
| **Securities classification (token)** | Delay token launch; ensure genuine utility; consider no-token path | Governance without token (multisig → optimistic governance) |
| **GDPR violation** | Minimize on-chain personal data; delete off-chain data on request; conduct DPIA | ZK proofs; no-log relayer policy; privacy policy |
| **Frontend seizure / DNS takedown** | IPFS-hosted alternative frontend; ENS domain; multiple independent frontends | Decentralized frontend deployment |
| **Stablecoin blacklisting** | Diversify collateral types; avoid over-reliance on USDC | Support ETH, WBTC, and other non-freezable collateral |

### 13.4 Worst-Case Scenario Analysis

#### Scenario 1: OFAC Designates Protocol Contract Addresses

**Trigger:** OFAC adds the PrivacyVault contract address to the SDN list.

**Impact:**
- All U.S. persons must cease interaction.
- Circle freezes any USDC held in the vault.
- U.S.-based RPC providers (Infura, Alchemy) refuse to serve transactions to the contract.
- Exchanges blacklist addresses that interacted with the vault.
- Frontend DNS may be seized.

**Response plan:**
1. Immediately engage OFAC counsel to understand the basis for designation and explore de-listing.
2. Communicate with users: funds are safe (non-custodial), but U.S. users must use self-relay through non-U.S. RPC endpoints to withdraw.
3. Deploy alternative frontend on IPFS with ENS domain.
4. Non-USDC collateral remains accessible (ETH, WBTC cannot be frozen at the token level).
5. Explore the Fifth Circuit's Tornado Cash ruling as potential legal basis for challenging the designation.
6. If USDC is frozen, work with Circle's legal team to argue that users' funds should be unfrozen (distinguishing from Tornado Cash's specific circumstances).

#### Scenario 2: Developer Arrest / Prosecution

**Trigger:** A core developer is arrested in a jurisdiction that has criminalized privacy protocol development.

**Impact:**
- Development may stall.
- Remaining team members face chilling effect.
- Protocol reputation is damaged.
- Institutional users may withdraw.

**Response plan:**
1. Legal defense fund activated (pre-established).
2. Development continues with distributed team (no single point of failure).
3. Foundation issues statement distinguishing the protocol from Tornado Cash (view keys, compliance architecture).
4. Accelerate decentralization timeline — move to Phase 4/5 to reduce developer nexus.
5. Engage civil liberties organizations (EFF, Coin Center) for amicus support.

#### Scenario 3: Regulatory Order to Add Global KYC

**Trigger:** A regulator orders the protocol to implement mandatory KYC for all users.

**Impact:**
- If the protocol is sufficiently decentralized (Phase 5), the order cannot be technically enforced at the contract level.
- If the protocol is still in Phase 1-3, the admin multisig could technically add a KYC requirement.

**Response plan:**
1. Argue that the protocol is software, not a service; the KYC obligation should attach to the frontend, not the protocol.
2. If the order targets the frontend, implement KYC at the frontend level while the protocol remains permissionless.
3. If the order targets the protocol contracts, evaluate whether compliance is technically feasible without breaking privacy for non-targeted users.
4. Engage industry coalitions to challenge the order if it is overly broad.
5. Accelerate decentralization to reduce the attack surface for future orders.

---

## Appendix A: Regulatory Reference Table

| Regulation / Framework | Jurisdiction | Relevance | Key Requirement |
|---|---|---|---|
| Bank Secrecy Act (BSA) | United States | AML/KYC | MSB registration, AML program, SAR filing |
| IEEPA / OFAC Regulations | United States | Sanctions | Screen against SDN list; do not facilitate transactions with sanctioned persons |
| Securities Act of 1933 | United States | Token classification | If token is a security, must register or qualify for exemption |
| Commodity Exchange Act | United States | Derivatives / lending | CFTC jurisdiction over leveraged commodity transactions |
| MiCA (Regulation 2023/1114) | European Union | Crypto-asset regulation | CASP authorization, AML/CFT compliance, consumer protection |
| AMLD6 (Directive 2024/1640) | European Union | Anti-money laundering | Enhanced AML obligations for crypto-asset service providers |
| Transfer of Funds Regulation | European Union | Travel Rule | Originator/beneficiary information for crypto transfers |
| GDPR (Regulation 2016/679) | European Union | Data privacy | Data protection by design, DPIA, data subject rights |
| Money Laundering Regulations 2017 | United Kingdom | AML | FCA registration for crypto-asset businesses |
| Financial Promotions Order | United Kingdom | Marketing | Restrictions on marketing crypto to UK consumers |
| Payment Services Act 2019 | Singapore | Licensing | License for digital payment token services |
| AMLO | Hong Kong | VASP regulation | SFC/HKMA license for VASPs |
| FATF Recommendation 16 | Global (soft law) | Travel Rule | Transfer originator/beneficiary information between VASPs |

## Appendix B: Glossary

| Term | Definition |
|---|---|
| **AML** | Anti-Money Laundering — regulations and procedures designed to prevent the generation of income through illegal actions. |
| **BSA** | Bank Secrecy Act — U.S. federal law requiring financial institutions to assist government agencies in detecting and preventing money laundering. |
| **CASP** | Crypto-Asset Service Provider — regulated entity under MiCA that provides crypto-asset services in the EU. |
| **DPIA** | Data Protection Impact Assessment — GDPR-required assessment of the impact of data processing on individuals' privacy. |
| **FATF** | Financial Action Task Force — intergovernmental body that sets global standards for AML/CFT. |
| **FinCEN** | Financial Crimes Enforcement Network — U.S. Treasury bureau that collects and analyzes financial transactions to combat financial crimes. |
| **FIU** | Financial Intelligence Unit — national agency responsible for receiving, analyzing, and disseminating financial intelligence. |
| **MSB** | Money Services Business — FinCEN designation for businesses that transmit money, exchange currencies, or cash checks. |
| **OFAC** | Office of Foreign Assets Control — U.S. Treasury office that administers and enforces economic sanctions. |
| **PEP** | Politically Exposed Person — individual who holds or has held a prominent public function; subject to enhanced due diligence. |
| **SAR** | Suspicious Activity Report — report filed by financial institutions when suspicious transactions are detected. |
| **SBT** | Soulbound Token — non-transferable NFT used as an on-chain attestation or credential. |
| **SDN List** | Specially Designated Nationals and Blocked Persons List — OFAC's list of sanctioned individuals and entities. |
| **Travel Rule** | FATF Recommendation 16 — requires that originator and beneficiary information accompany crypto-asset transfers. |
| **UBO** | Ultimate Beneficial Owner — the natural person who ultimately owns or controls a legal entity. |
| **VASP** | Virtual Asset Service Provider — entity that provides virtual asset services as defined by FATF. |
| **View Key** | Cryptographic key that grants read-only access to a user's encrypted position data without enabling fund movement. |

## Appendix C: Revision History

| Version | Date | Changes |
|---|---|---|
| v0.1.0 | 2026-02-23 | Initial draft |

---

*This document is a living framework and will be updated as regulations evolve, legal precedents are established, and the protocol matures. All compliance decisions should be validated by qualified legal counsel in the relevant jurisdiction.*
