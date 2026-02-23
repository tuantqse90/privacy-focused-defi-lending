# ZK Privacy Middleware — Tokenomics & Fee Model

## v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team
**Related:** [Technical Specification](./TECHNICAL_SPEC.md) | [Threat Model](./THREAT_MODEL.md)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Fee Architecture Overview](#2-fee-architecture-overview)
3. [Protocol Fee](#3-protocol-fee)
4. [Relayer Fee Model](#4-relayer-fee-model)
5. [Liquidation Incentives](#5-liquidation-incentives)
6. [Insurance Fund](#6-insurance-fund)
7. [Token Model (Future Consideration)](#7-token-model-future-consideration)
8. [Revenue Projections](#8-revenue-projections)
9. [Fee Parameter Tables](#9-fee-parameter-tables)
10. [Competitive Analysis](#10-competitive-analysis)
11. [Economic Security Analysis](#11-economic-security-analysis)
12. [Fee Implementation Details](#12-fee-implementation-details)

---

## 1. Executive Summary

### 1.1 Why a Fee Model Matters

The ZK Privacy Middleware Layer sits between users and underlying lending protocols (Morpho V2, Curvance, TownSquare) on Monad. Unlike a standalone protocol that captures all lending yield, this middleware earns zero interest spread — the user's collateral and debt positions are pass-through to the underlying protocol. The middleware's **sole value proposition is privacy**, and its fee model must justify the cost of that privacy while remaining competitive enough to attract TVL.

A well-designed fee model serves three purposes:

1. **Sustainability** — fund ongoing development, audits, relayer infrastructure, and incident response.
2. **Security** — capitalize an insurance fund that covers bad debt, circuit exploits, and oracle failures.
3. **Incentive alignment** — ensure relayers, liquidation bots, and protocol operators are economically motivated to maintain uptime and correctness.

### 1.2 Revenue Sources Overview

| Revenue Source | Payer | Recipient | Trigger |
|---|---|---|---|
| Protocol fee (deposit) | Depositor | Treasury multisig | Each deposit into PrivacyVault |
| Protocol fee (borrow) | Borrower | Treasury multisig | Each borrow origination |
| Relayer fee | User (any operation) | Relayer operator | Each relayed transaction |
| Liquidation bonus share | Liquidated position | Liquidator + Treasury | Each liquidation event |
| Insurance fund contribution | Treasury allocation | Insurance fund contract | Continuous (% of protocol fees) |

### 1.3 Key Design Goals

| Goal | Constraint |
|---|---|
| **Privacy-preserving fees** | Fees must be deductible within ZK proofs; no fee logic may leak user identity or position size |
| **Competitive with direct usage** | Total cost overhead (privacy premium) must stay below 50 bps annualized for typical users |
| **Sustainable at low TVL** | Protocol must reach break-even at $10M TVL with conservative fee parameters |
| **Fair across user sizes** | No regressive fee structure; small users should not pay disproportionately more |
| **Governable** | All fee parameters must be adjustable by governance (multisig initially, DAO later) |
| **Transparent accounting** | All fee flows must be verifiable on-chain despite privacy of individual positions |

---

## 2. Fee Architecture Overview

### 2.1 Fee Flow Diagram

```
                                     FEE FLOW ARCHITECTURE
                                     =====================

  ┌──────────────┐                                                    ┌──────────────────┐
  │              │   Deposit Amount                                   │                  │
  │              │──────────────────────────────────────────────────►  │                  │
  │              │         │                                          │                  │
  │              │         ▼                                          │                  │
  │              │   ┌─────────────────┐                              │                  │
  │    USER      │   │ Protocol Fee    │──── deposit_fee ──────────►  │   TREASURY       │
  │              │   │ (on deposit)    │    (0-30 bps)                │   MULTISIG       │
  │              │   └─────────────────┘                              │   (3-of-5)       │
  │              │         │                                          │                  │
  │              │         ▼                                          │       │          │
  │              │   Net amount enters PrivacyVault                   │       │          │
  │              │                                                    │       ▼          │
  │              │                                                    │  ┌────────────┐  │
  │              │   On Borrow / Repay / Withdraw:                    │  │ Insurance  │  │
  │              │   ┌─────────────────┐                              │  │ Fund       │  │
  │              │   │ Relayer Fee     │──── relayer_fee ──────────►  │  │ (20% of    │  │
  │              │   │ (deducted from  │    (dynamic, gas + markup)   │  │  protocol  │  │
  │              │   │  note in ZK     │         │                    │  │  fees)     │  │
  │              │   │  proof)         │         ▼                    │  └────────────┘  │
  │              │   └─────────────────┘   ┌──────────────┐          │                  │
  │              │                         │   RELAYER     │          │                  │
  │              │                         │   OPERATOR    │          │                  │
  │              │   On Borrow:            └──────────────┘          │                  │
  │              │   ┌─────────────────┐                              │                  │
  │              │   │ Borrow Fee      │──── borrow_fee ──────────►  │                  │
  │              │   │ (on origination)│    (5-15 bps of             │                  │
  │              │   └─────────────────┘     borrow amount)          │                  │
  │              │                                                    │                  │
  └──────────────┘                                                    └──────────────────┘

  ┌──────────────────────────────────────────────────────────────────────────────────────┐
  │                              ON LIQUIDATION                                          │
  │                                                                                      │
  │  Unhealthy Position ──► Liquidation Circuit ──► Collateral Seized                   │
  │                                                       │                              │
  │                               ┌───────────────────────┼───────────────┐              │
  │                               │                       │               │              │
  │                               ▼                       ▼               ▼              │
  │                        Liquidator Bonus         Debt Covered     Protocol Share       │
  │                        (3-5% of seized)        (sent to pool)   (10% of bonus        │
  │                                                                  → Insurance Fund)   │
  │                                                                                      │
  └──────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Who Pays, Who Earns, When

| Fee Type | Who Pays | Who Earns | When Collected | How Collected |
|---|---|---|---|---|
| **Deposit protocol fee** | Depositor | Treasury | At deposit time | Deducted from deposit amount before note creation |
| **Borrow origination fee** | Borrower | Treasury | At borrow time | Deducted from note collateral in ZK proof |
| **Relayer fee** | User (borrower, repayer, withdrawer) | Relayer operator | At relay submission | Encoded in ZK proof; deducted from note amount |
| **Liquidation bonus** | Liquidated position | Liquidator (90%) + Insurance (10%) | At liquidation | Seized collateral split on-chain |
| **Insurance fund contribution** | Treasury | Insurance fund | Periodic sweep | 20% of all protocol fee revenue swept to insurance |

### 2.3 How Fees Are Encoded in ZK Proofs

Fees must be handled within the ZK circuit to preserve privacy. The key insight: **fees are deducted from the note's collateral balance before the new commitment is computed**, so the fee amount becomes a public input but is not linkable to the user's identity.

```
ZK Proof Public Inputs (Borrow Example):
─────────────────────────────────────────
  merkle_root            ← Which tree state
  nullifier              ← Consumes old note (unlinkable to user)
  new_commitment         ← New note with reduced collateral
  borrow_amount          ← How much to borrow
  recipient              ← Where borrowed tokens go
  oracle_price_*         ← Current prices
  relayer_address        ← Who gets the fee
  relayer_fee            ← Fee amount (public, but not linked to user)
  max_relayer_fee        ← User's cap (prevents excessive fees)

Circuit Constraint:
  new_note.amount = old_note.amount - relayer_fee
  relayer_fee <= max_relayer_fee
  health_factor(new_note) >= minimum_threshold
```

The protocol fee on deposits is NOT inside the ZK proof — it is deducted transparently at the smart contract level before the note commitment is created. This is acceptable because the deposit amount is already a public input (it must match the tokens transferred).

---

## 3. Protocol Fee

### 3.1 Fee on Deposits

A fee is charged on each deposit into the PrivacyVault. This fee is deducted from the deposited amount before the note commitment is created.

| Parameter | Value |
|---|---|
| **Fee rate** | 10 bps (0.10%) at launch; governance-adjustable |
| **Min fee** | 0 bps |
| **Max fee** | 50 bps (0.50%) — hardcoded ceiling |
| **Recipient** | Treasury multisig (`feeRecipient` in PrivacyVault.sol) |
| **Applied to** | Net deposit amount (after any token-level fees) |

**Example:** A user deposits 10 ETH. At 10 bps, the protocol fee is 0.01 ETH. The note is created for 9.99 ETH.

**Rationale:** The deposit fee covers the cost of expanding the anonymity set. Every deposit adds a leaf to the Merkle tree, consuming on-chain storage. The fee also provides immediate revenue at the point of capital entry.

### 3.2 Fee on Borrows

A borrow origination fee is charged each time a user borrows against their collateral. This fee is deducted from the note's collateral amount within the ZK proof, similar to the relayer fee mechanism.

| Parameter | Value |
|---|---|
| **Fee rate** | 5 bps (0.05%) of borrow amount at launch |
| **Min fee** | 0 bps |
| **Max fee** | 25 bps (0.25%) — hardcoded ceiling |
| **Recipient** | Treasury multisig |
| **Applied to** | Borrow amount (denominated in collateral token equivalent) |

**Example:** A user with 10 ETH collateral borrows $5,000 USDC. At 5 bps, the borrow fee is $2.50 worth of collateral deducted from the note.

**Implementation:** The borrow fee is converted to collateral terms using the oracle price and deducted alongside the relayer fee:

```
new_note.amount = old_note.amount - relayer_fee - borrow_fee_in_collateral
```

The ZK circuit enforces that the combined fee deduction does not push the health factor below the minimum threshold.

### 3.3 Fee on Withdrawals

| Parameter | Value |
|---|---|
| **Fee rate** | 0 bps (no withdrawal fee at launch) |
| **Rationale** | Withdrawal fees discourage liquidity and create poor UX. Revenue is captured at deposit and borrow. |
| **Future consideration** | A small withdrawal fee (1-5 bps) may be introduced if exit velocity creates protocol instability |

### 3.4 Fee Recipient and Governance

The `feeRecipient` address in PrivacyVault.sol points to a 3-of-5 Gnosis Safe multisig. Fee parameter changes follow this process:

```
Governance Flow for Fee Changes:
────────────────────────────────
1. Proposal posted to governance forum (7-day discussion)
2. Multisig signers review and vote (3-of-5 required)
3. Timelock delay: 48 hours after signing before execution
4. Fee change event emitted on-chain (FeeUpdated)
5. Frontend displays updated fee schedule to users

Note: Hardcoded ceilings (50 bps deposit, 25 bps borrow) cannot be
changed without a contract upgrade, which requires a full audit cycle.
```

### 3.5 Privacy Premium: Protocol Fee vs Direct Usage

| Metric | Direct Morpho V2 | Direct Curvance | Via Privacy Middleware |
|---|---|---|---|
| Deposit fee | 0 bps | 0 bps | 10 bps (one-time) |
| Borrow origination fee | 0 bps | 0 bps | 5 bps (per borrow) |
| Ongoing interest rate | Market rate R% | Market rate R% | Same R% (pass-through) |
| Withdrawal fee | 0 bps | 0 bps | 0 bps |
| Gas cost per operation | User pays gas | User pays gas | Relayer fee (~$0.50-2.00) |
| **Annualized cost on $100K, 1 borrow** | Gas only (~$5) | Gas only (~$5) | ~$105 + relayer fees |
| **What you get for the premium** | Full transparency | Full transparency | Position privacy, unlinkable identity, MEV protection |

**Privacy premium analysis:**

```python
def annualized_privacy_premium(
    deposit_amount: float,    # USD
    deposit_fee_bps: float,   # basis points
    borrow_fee_bps: float,    # basis points
    num_borrows_per_year: int,
    avg_borrow_size_usd: float,
    relayer_fee_per_tx: float,  # USD
    num_relayed_txs_per_year: int,
    holding_period_years: float
) -> dict:
    """Calculate the total cost of using the privacy middleware vs direct protocol usage."""

    # One-time deposit fee (amortized over holding period)
    deposit_fee = deposit_amount * (deposit_fee_bps / 10_000)
    annualized_deposit_fee = deposit_fee / holding_period_years

    # Borrow origination fees
    annual_borrow_fees = num_borrows_per_year * avg_borrow_size_usd * (borrow_fee_bps / 10_000)

    # Relayer fees (gas abstraction cost)
    annual_relayer_fees = num_relayed_txs_per_year * relayer_fee_per_tx

    # Total annual privacy premium
    total_annual = annualized_deposit_fee + annual_borrow_fees + annual_relayer_fees

    # As basis points of deposit
    premium_bps = (total_annual / deposit_amount) * 10_000

    return {
        "annualized_deposit_fee": annualized_deposit_fee,
        "annual_borrow_fees": annual_borrow_fees,
        "annual_relayer_fees": annual_relayer_fees,
        "total_annual_premium_usd": total_annual,
        "premium_bps": premium_bps
    }


# Scenario: Typical user
result = annualized_privacy_premium(
    deposit_amount=100_000,       # $100K deposit
    deposit_fee_bps=10,           # 0.10%
    borrow_fee_bps=5,             # 0.05%
    num_borrows_per_year=4,       # Borrows quarterly
    avg_borrow_size_usd=50_000,   # $50K per borrow
    relayer_fee_per_tx=1.0,       # $1 per relayed tx
    num_relayed_txs_per_year=12,  # Monthly activity
    holding_period_years=1.0      # 1 year
)

# Result:
# annualized_deposit_fee:    $100.00
# annual_borrow_fees:        $100.00
# annual_relayer_fees:        $12.00
# total_annual_premium_usd:  $212.00
# premium_bps:               21.2 bps
```

**Conclusion:** For a $100K depositor with moderate activity, the annualized privacy premium is approximately **21 bps** — well below the 50 bps target. For a $1M depositor, the premium drops to approximately **3 bps** (deposit fee dominates, and it amortizes with scale).

### 3.6 Fee Waiver and Discount Mechanisms

| Mechanism | Discount | Eligibility | Implementation |
|---|---|---|---|
| **Early adopter waiver** | 100% deposit fee waiver | First 90 days after launch | Time-based check in `deposit()` |
| **Large depositor discount** | 50% deposit fee (5 bps instead of 10) | Deposits >= 100 ETH (or $250K equivalent) | Denomination-tier check |
| **Repeat user loyalty** | 25% borrow fee reduction | Users with >5 historical borrows | Note counter in commitment (future) |
| **Governance token holder** | Up to 50% fee reduction | vePRIVACY holders (future; see Section 7) | Token balance check at deposit time |

> **Privacy Note:** Fee discounts based on user history require careful design to avoid linking past and present activity. The "repeat user" discount is deferred until a privacy-preserving reputation mechanism is implemented (e.g., ZK proof of past note count without revealing which notes).

---

## 4. Relayer Fee Model

### 4.1 How Relayer Fees Work

The relayer submits transactions on behalf of users, paying gas in MON (Monad's native token). To compensate the relayer without compromising user privacy, the fee is **deducted from the user's note inside the ZK proof**:

1. User generates a proof that includes `relayer_fee` as a public input.
2. The circuit computes `new_note.amount = old_note.amount - relayer_fee`.
3. The circuit enforces `relayer_fee <= max_relayer_fee` (user-specified cap).
4. The `relayer_address` is also a public input — only that specific relayer can submit the proof.
5. On-chain, the PrivacyVault transfers `relayer_fee` worth of collateral tokens to the relayer.

**Key property:** The relayer learns the fee amount and the proof data, but cannot link the transaction to a specific depositor. The deposit event and the borrow/withdraw event use different nullifiers derived from different action nonces.

### 4.2 Dynamic Fee Calculation

Relayer fees are calculated dynamically based on current network conditions:

```
relayer_fee = (estimated_gas * gas_price * fee_multiplier) + priority_fee
```

Where:
- `estimated_gas` — estimated gas for the operation (varies by circuit type)
- `gas_price` — current Monad gas price in MON
- `fee_multiplier` — relayer markup (default: 1.10, i.e., 10% over gas cost)
- `priority_fee` — optional tip for faster inclusion

### 4.3 Fee Estimation Algorithm

```python
from dataclasses import dataclass
from enum import Enum


class OperationType(Enum):
    BORROW = "borrow"
    REPAY = "repay"
    WITHDRAW = "withdraw"
    LIQUIDATE = "liquidate"


# Estimated gas costs by operation (from Technical Spec Section 6.8)
GAS_ESTIMATES = {
    OperationType.BORROW: 350_000,
    OperationType.REPAY: 300_000,
    OperationType.WITHDRAW: 350_000,
    OperationType.LIQUIDATE: 400_000,
}

# Overhead for relay contract call, nonce check, signature verification
RELAY_OVERHEAD_GAS = 50_000


@dataclass
class FeeEstimate:
    operation: OperationType
    estimated_gas: int
    gas_price_wei: int
    fee_wei: int
    fee_mon: float
    fee_usd: float
    fee_in_collateral: float    # Converted to collateral token units
    breakdown: dict


def estimate_relayer_fee(
    operation: OperationType,
    gas_price_wei: int,
    mon_price_usd: float,
    collateral_price_usd: float,
    fee_multiplier: float = 1.10,
    min_fee_usd: float = 0.25,
    priority_fee_wei: int = 0,
) -> FeeEstimate:
    """
    Estimate the relayer fee for a given operation.

    Parameters:
        operation: The type of operation being relayed.
        gas_price_wei: Current gas price on Monad in wei.
        mon_price_usd: Current MON/USD price.
        collateral_price_usd: Price of the collateral token in USD.
        fee_multiplier: Relayer markup over gas cost (default 10%).
        min_fee_usd: Minimum fee floor in USD.
        priority_fee_wei: Optional priority fee in wei.

    Returns:
        FeeEstimate with breakdown.
    """
    # Step 1: Calculate base gas cost
    base_gas = GAS_ESTIMATES[operation] + RELAY_OVERHEAD_GAS
    base_cost_wei = base_gas * gas_price_wei

    # Step 2: Apply multiplier (relayer profit margin)
    marked_up_cost_wei = int(base_cost_wei * fee_multiplier)

    # Step 3: Add priority fee
    total_fee_wei = marked_up_cost_wei + priority_fee_wei

    # Step 4: Convert to USD
    fee_mon = total_fee_wei / 1e18
    fee_usd = fee_mon * mon_price_usd

    # Step 5: Apply minimum fee floor
    if fee_usd < min_fee_usd:
        fee_usd = min_fee_usd
        fee_mon = fee_usd / mon_price_usd
        total_fee_wei = int(fee_mon * 1e18)

    # Step 6: Convert to collateral token units
    fee_in_collateral = fee_usd / collateral_price_usd

    return FeeEstimate(
        operation=operation,
        estimated_gas=base_gas,
        gas_price_wei=gas_price_wei,
        fee_wei=total_fee_wei,
        fee_mon=fee_mon,
        fee_usd=fee_usd,
        fee_in_collateral=fee_in_collateral,
        breakdown={
            "base_gas_cost_wei": base_cost_wei,
            "markup_amount_wei": marked_up_cost_wei - base_cost_wei,
            "priority_fee_wei": priority_fee_wei,
            "markup_pct": (fee_multiplier - 1.0) * 100,
            "min_fee_applied": fee_usd == min_fee_usd,
        }
    )


# Example usage with realistic Monad parameters
estimate = estimate_relayer_fee(
    operation=OperationType.BORROW,
    gas_price_wei=25_000_000_000,        # 25 gwei
    mon_price_usd=20.0,                  # $20/MON (hypothetical)
    collateral_price_usd=3_500.0,        # $3,500/ETH
    fee_multiplier=1.10,
    min_fee_usd=0.25,
)

# Result:
# estimated_gas:       400,000
# gas_price_wei:       25 gwei
# base_cost:           0.01 MON ($0.20)
# after 10% markup:    0.011 MON ($0.22)
# min fee applied:     Yes -> $0.25
# fee_in_collateral:   0.0000714 ETH (~$0.25)
```

### 4.4 Relayer Competition Model

The protocol supports **multiple authorized relayers** competing on fees:

```
┌─────────────────────────────────────────────────────────────┐
│                    RELAYER MARKETPLACE                       │
│                                                             │
│   ┌──────────┐   ┌──────────┐   ┌──────────┐              │
│   │ Relayer A │   │ Relayer B │   │ Relayer C │              │
│   │ Fee: $0.30│   │ Fee: $0.25│   │ Fee: $0.35│              │
│   │ Uptime:99%│   │ Uptime:97%│   │ Uptime:99%│              │
│   └─────┬────┘   └─────┬────┘   └─────┬────┘              │
│         │              │              │                     │
│         └──────────────┼──────────────┘                     │
│                        ▼                                    │
│              ┌─────────────────┐                            │
│              │  Client selects  │                            │
│              │  cheapest viable │                            │
│              │  relayer         │                            │
│              └─────────────────┘                            │
│                                                             │
│   Competition floor: on-chain minFee per operation type     │
│   Competition ceiling: user's max_relayer_fee in proof      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Mechanism:**
1. The client queries all authorized relayers' `GET /fee-estimate` endpoints.
2. The client selects the relayer offering the lowest fee (or highest reliability).
3. The client generates a proof with that relayer's address and fee.
4. If the chosen relayer is offline, the client must regenerate the proof for a different relayer (the `relayer_address` is bound in the proof).

**Authorization:** Relayers must be whitelisted via `Relayer.sol.addRelayer()`. At launch, the protocol team operates the sole relayer. Third-party relayers can be added after a vetting process and security review. A permissionless relayer registry with staking requirements is planned for a later phase.

### 4.5 Self-Relay Economics

Users can bypass the relayer entirely by submitting transactions from their own wallet. This is always possible but has privacy trade-offs:

| Factor | Relayer | Self-Relay |
|---|---|---|
| **Privacy** | High (relayer pays gas from its own wallet) | Lower (user must fund a fresh wallet with MON, creating a linkability vector) |
| **Cost** | Relayer fee (gas + ~10% markup) | Gas only (no markup) |
| **UX** | Seamless (single click) | Complex (bridge/CEX → fresh wallet → submit) |
| **Latency** | Depends on relayer queue | Immediate |

**When self-relay is economically rational:**

```python
def should_self_relay(
    relayer_fee_usd: float,
    gas_cost_usd: float,
    bridge_fee_usd: float,         # Cost to fund fresh wallet
    privacy_value_usd: float,      # User's willingness to pay for privacy
) -> dict:
    """Determine if self-relay is economically rational."""

    relayer_total = relayer_fee_usd
    self_relay_total = gas_cost_usd + bridge_fee_usd

    # Privacy cost: self-relay degrades privacy; assign a value
    self_relay_privacy_adjusted = self_relay_total + privacy_value_usd

    return {
        "relayer_cost": relayer_total,
        "self_relay_cost": self_relay_total,
        "self_relay_privacy_adjusted": self_relay_privacy_adjusted,
        "recommendation": "self_relay" if self_relay_total < relayer_total
                          and privacy_value_usd == 0
                          else "use_relayer",
        "savings": relayer_total - self_relay_total
    }


# For most users, relayer is preferred:
# relayer_fee = $0.50, gas = $0.20, bridge = $1.00, privacy_value = $5.00
# -> use_relayer (self-relay costs $1.20 base + $5.00 privacy loss)
```

**Recommendation:** Self-relay should only be used for testing or by users who do not require strong privacy guarantees. The protocol should make relayer usage the default and frictionless path.

### 4.6 Relayer Profitability Analysis

```python
@dataclass
class RelayerProfitModel:
    """Monthly profitability model for a relayer operator."""

    # Revenue
    avg_fee_per_tx_usd: float
    txs_per_day: int

    # Costs
    gas_cost_per_tx_usd: float
    server_cost_monthly: float         # Infrastructure (cloud + Redis + RPC)
    rpc_node_cost_monthly: float       # Dedicated Monad RPC node
    monitoring_cost_monthly: float     # Alerting, logging

    def monthly_revenue(self) -> float:
        return self.avg_fee_per_tx_usd * self.txs_per_day * 30

    def monthly_gas_cost(self) -> float:
        return self.gas_cost_per_tx_usd * self.txs_per_day * 30

    def monthly_gross_profit(self) -> float:
        return self.monthly_revenue() - self.monthly_gas_cost()

    def monthly_operating_cost(self) -> float:
        return (self.server_cost_monthly +
                self.rpc_node_cost_monthly +
                self.monitoring_cost_monthly)

    def monthly_net_profit(self) -> float:
        return self.monthly_gross_profit() - self.monthly_operating_cost()

    def break_even_txs_per_day(self) -> float:
        margin_per_tx = self.avg_fee_per_tx_usd - self.gas_cost_per_tx_usd
        if margin_per_tx <= 0:
            return float('inf')
        return self.monthly_operating_cost() / (margin_per_tx * 30)


# Scenario analysis
scenarios = {
    "Low volume": RelayerProfitModel(
        avg_fee_per_tx_usd=0.50,
        txs_per_day=50,
        gas_cost_per_tx_usd=0.20,
        server_cost_monthly=200,
        rpc_node_cost_monthly=300,
        monitoring_cost_monthly=50,
    ),
    "Medium volume": RelayerProfitModel(
        avg_fee_per_tx_usd=0.50,
        txs_per_day=500,
        gas_cost_per_tx_usd=0.20,
        server_cost_monthly=500,
        rpc_node_cost_monthly=300,
        monitoring_cost_monthly=100,
    ),
    "High volume": RelayerProfitModel(
        avg_fee_per_tx_usd=0.40,   # Competition drives down fees
        txs_per_day=5000,
        gas_cost_per_tx_usd=0.20,
        server_cost_monthly=2000,
        rpc_node_cost_monthly=500,
        monitoring_cost_monthly=200,
    ),
}

# Results:
# Low volume:    Revenue $750/mo, Gas $300, Infra $550, Net: -$100/mo (LOSS)
# Medium volume: Revenue $7,500/mo, Gas $3,000, Infra $900, Net: +$3,600/mo
# High volume:   Revenue $60,000/mo, Gas $30,000, Infra $2,700, Net: +$27,300/mo
#
# Break-even: ~61 txs/day at $0.50 fee and $0.20 gas cost
```

### 4.7 Fee Denomination

Relayer fees are denominated in the **collateral token** of the note being operated on:

| Collateral Token | Fee Denominated In | Conversion |
|---|---|---|
| ETH | ETH | Direct |
| WBTC | WBTC | Direct |
| USDC | USDC | Direct |
| Other ERC-20 | Same token | Direct |

The relayer receives the collateral token and can swap to MON (for gas) or stablecoins (for accounting) at their discretion. This design avoids requiring users to hold MON, which would compromise privacy (acquiring MON creates a linkability vector).

---

## 5. Liquidation Incentives

### 5.1 Liquidation Bonus Structure

When a position becomes unhealthy (health factor < 1.0), any party can trigger liquidation by submitting a valid ZK proof. The liquidator earns a **bonus** paid from the liquidated position's collateral.

| Parameter | Value | Source |
|---|---|---|
| **Liquidation bonus** | 5% (asset-specific, set per adapter) | `MorphoAdapter.liquidationBonuses[asset]` |
| **Protocol share of bonus** | 10% of the bonus (i.e., 0.5% of seized amount) | Sent to insurance fund |
| **Liquidator net bonus** | 90% of the bonus (i.e., 4.5% of seized amount) | Sent to `liquidator_address` |

**Liquidation math (from `liquidate.nr`):**

```
debt_to_cover: Amount of debt the liquidator wants to repay
seized_collateral = (debt_to_cover * oracle_price_debt * (1 + liquidation_bonus))
                    / oracle_price_collateral

Example:
  Position: 10 ETH collateral ($35,000), 28,000 USDC debt
  ETH price drops to $3,000 → Health factor = (10 * 3000 * 0.825) / 28,000 = 0.884 < 1.0
  Liquidator covers 14,000 USDC debt (50% close factor)
  Seized = (14,000 * 1.0 * 1.05) / 3,000 = 4.9 ETH
  Liquidator pays: 14,000 USDC
  Liquidator receives: 4.9 ETH ($14,700 at $3,000/ETH)
  Liquidator gross profit: $700
  Protocol share (10% of bonus): $70 → Insurance fund
  Liquidator net profit: $630
```

### 5.2 Close Factor

| Parameter | Value | Rationale |
|---|---|---|
| **Close factor** | 50% (`CLOSE_FACTOR = 0.5e18` in MorphoAdapter) | Matches Morpho V2 default; prevents full position wipeout in single liquidation |
| **Minimum** | 10% (hardcoded floor) | Ensures liquidations are worth the gas |
| **Maximum** | 100% (only for deeply underwater positions, future) | Full liquidation when health factor < 0.5 |

The close factor limits how much of a position's debt can be covered in a single liquidation transaction:

```
max_debt_to_cover = total_debt * close_factor
```

### 5.3 Liquidation Penalty Alignment

The privacy middleware's liquidation parameters **must align with or be stricter than** the underlying protocol's parameters:

| Parameter | Morpho V2 | Curvance | Privacy Middleware |
|---|---|---|---|
| Liquidation threshold (ETH) | 82.5% LTV | 80% LTV | Uses adapter value (pass-through) |
| Liquidation bonus (ETH) | 5% | 5-10% | Uses adapter value (pass-through) |
| Close factor | 50% | 50% | Uses adapter value (hardcoded at 50%) |

**Critical invariant:** The privacy middleware does NOT define its own liquidation parameters. It reads them from the lending adapter at proof verification time. This ensures that if Morpho or Curvance changes their parameters, the middleware automatically respects the new values (after an oracle price update).

### 5.4 Liquidation Bot Economics

```python
@dataclass
class LiquidationBotProfitModel:
    """Per-liquidation and monthly profitability model."""

    # Revenue
    avg_seized_collateral_usd: float
    liquidation_bonus_pct: float          # e.g., 0.05 = 5%
    protocol_share_of_bonus_pct: float    # e.g., 0.10 = 10%

    # Costs
    gas_cost_per_liquidation_usd: float
    proof_generation_time_sec: float      # CPU cost
    server_cost_monthly: float
    capital_required_usd: float           # Must hold debt tokens to repay

    # Volume
    liquidations_per_day: float

    def gross_profit_per_liquidation(self) -> float:
        bonus = self.avg_seized_collateral_usd * self.liquidation_bonus_pct
        net_bonus = bonus * (1 - self.protocol_share_of_bonus_pct)
        return net_bonus - self.gas_cost_per_liquidation_usd

    def monthly_gross_profit(self) -> float:
        return self.gross_profit_per_liquidation() * self.liquidations_per_day * 30

    def monthly_net_profit(self) -> float:
        return self.monthly_gross_profit() - self.server_cost_monthly

    def roi_annualized(self) -> float:
        if self.capital_required_usd == 0:
            return float('inf')
        annual_net = self.monthly_net_profit() * 12
        return annual_net / self.capital_required_usd


# Conservative scenario
bot = LiquidationBotProfitModel(
    avg_seized_collateral_usd=10_000,   # Average liquidation size
    liquidation_bonus_pct=0.05,          # 5%
    protocol_share_of_bonus_pct=0.10,    # 10% to insurance
    gas_cost_per_liquidation_usd=2.00,   # Higher gas for liquidation circuit
    proof_generation_time_sec=6.0,
    server_cost_monthly=500,
    capital_required_usd=50_000,         # Must hold stablecoins for repayment
    liquidations_per_day=2,
)

# Per liquidation:
#   Seized: $10,000
#   Gross bonus: $500 (5%)
#   Net bonus (after 10% protocol share): $450
#   Gas cost: $2
#   Net per liquidation: $448
#
# Monthly:
#   Gross: $448 * 2 * 30 = $26,880
#   Net (after infra): $26,380
#   Annualized ROI on $50K capital: 633%
```

### 5.5 Privacy-Preserving Liquidation Rewards

The liquidation bonus is sent to the `liquidator_address` specified in the ZK proof's public inputs. The liquidator's identity is **public** (they receive tokens on-chain), but the **liquidated user's identity remains hidden**:

- The nullifier consumed does not reveal which user was liquidated.
- The new commitment (reduced-collateral note) cannot be linked to the original deposit.
- The seized collateral amount is public (necessary for the bonus calculation), but not linked to a specific depositor.

**Trade-off:** The liquidation amount, oracle prices, and bonus are all public inputs. An observer can reconstruct the approximate position size of the liquidated user. This is a known privacy limitation accepted for protocol solvency. See Threat Model T-OFF-05 for analysis.

### 5.6 Bad Debt Socialization

When a liquidation does not fully cover the outstanding debt (e.g., during a flash crash where collateral value drops below debt), bad debt accumulates.

```
Bad Debt Waterfall:
───────────────────

1. Liquidation bonus absorbed first
   → Bonus reduced from 5% to 0% if needed to cover debt

2. Insurance fund covers remaining bad debt
   → Up to 100% of insurance fund balance

3. If insurance fund exhausted:
   → Bad debt socialized across all depositors of the affected asset
   → Each depositor's note value reduced pro-rata
   → Implemented via a "bad debt factor" applied at withdrawal time

4. If bad debt exceeds all reserves:
   → Protocol paused for the affected asset
   → Governance decides on recovery plan
```

**Socialized loss formula:**

```
loss_factor = bad_debt / total_deposits_of_asset
user_loss = user_note_amount * loss_factor
user_withdrawal = user_note_amount - user_loss
```

> **Implementation Note:** Bad debt socialization is a last resort. The primary defense layers are conservative liquidation thresholds, the insurance fund, and deposit caps during early phases (see Threat Model Section 9.4).

---

## 6. Insurance Fund

### 6.1 Purpose

The insurance fund is a protocol-owned reserve designed to cover losses from:

| Risk | Example Scenario |
|---|---|
| **Bad debt** | Flash crash causes collateral value to drop below debt before liquidation completes |
| **Circuit exploit** | A bug in a ZK circuit allows undercollateralized borrowing (see Threat Model T-ZK-01) |
| **Oracle failure** | Oracle reports incorrect price, causing incorrect liquidation or borrowing |
| **Smart contract bug** | Reentrancy or logic error in PrivacyVault or adapters |

### 6.2 Funding Sources

| Source | Contribution Rate | Notes |
|---|---|---|
| **Protocol fee revenue** | 20% of all protocol fees | Primary funding source |
| **Liquidation bonus share** | 10% of all liquidation bonuses | Grows during volatile markets |
| **Direct donations** | 100% | Ecosystem grants, partner contributions |
| **Yield on reserves** | 100% of generated yield | Insurance fund assets can earn yield in low-risk strategies |

**Example monthly funding at $50M TVL:**

```python
def monthly_insurance_fund_growth(
    tvl: float,
    deposit_fee_bps: float,
    monthly_new_deposits_pct: float,     # % of TVL in new deposits per month
    borrow_fee_bps: float,
    monthly_borrows_pct: float,          # % of TVL borrowed per month
    protocol_fee_to_insurance_pct: float,
    monthly_liquidation_volume_pct: float,  # % of TVL liquidated per month
    liquidation_bonus_pct: float,
    bonus_to_insurance_pct: float,
) -> dict:
    """Calculate monthly insurance fund inflows."""

    # Protocol fee revenue
    new_deposits = tvl * monthly_new_deposits_pct
    deposit_fee_revenue = new_deposits * (deposit_fee_bps / 10_000)

    borrow_volume = tvl * monthly_borrows_pct
    borrow_fee_revenue = borrow_volume * (borrow_fee_bps / 10_000)

    total_protocol_fees = deposit_fee_revenue + borrow_fee_revenue
    insurance_from_fees = total_protocol_fees * protocol_fee_to_insurance_pct

    # Liquidation bonus share
    liquidation_volume = tvl * monthly_liquidation_volume_pct
    total_bonus = liquidation_volume * liquidation_bonus_pct
    insurance_from_liquidations = total_bonus * bonus_to_insurance_pct

    total_insurance_inflow = insurance_from_fees + insurance_from_liquidations

    return {
        "total_protocol_fees": total_protocol_fees,
        "insurance_from_fees": insurance_from_fees,
        "insurance_from_liquidations": insurance_from_liquidations,
        "total_monthly_inflow": total_insurance_inflow,
        "annualized_inflow": total_insurance_inflow * 12,
    }


result = monthly_insurance_fund_growth(
    tvl=50_000_000,                        # $50M
    deposit_fee_bps=10,                     # 0.10%
    monthly_new_deposits_pct=0.10,          # 10% of TVL in new deposits
    borrow_fee_bps=5,                       # 0.05%
    monthly_borrows_pct=0.15,              # 15% of TVL borrowed
    protocol_fee_to_insurance_pct=0.20,    # 20% of protocol fees
    monthly_liquidation_volume_pct=0.02,   # 2% of TVL liquidated
    liquidation_bonus_pct=0.05,            # 5%
    bonus_to_insurance_pct=0.10,           # 10% of bonus
)

# Results:
# total_protocol_fees:          $8,750/month
# insurance_from_fees:          $1,750/month
# insurance_from_liquidations:  $5,000/month
# total_monthly_inflow:         $6,750/month
# annualized_inflow:            $81,000/year
```

### 6.3 Fund Size Targets

| Protocol Phase | TVL Range | Target Fund Size | Rationale |
|---|---|---|---|
| Alpha | $0 - $100K | 10% of TVL ($10K) | Minimal buffer; deposit caps limit exposure |
| Beta | $100K - $1M | 5% of TVL ($50K) | Post-audit; lower risk |
| Production | $1M - $10M | 3% of TVL ($300K) | Proven track record |
| Scale | $10M - $100M | 2% of TVL ($2M) | Mature protocol; diversified risk |
| Mature | $100M+ | 1% of TVL ($1M+) | Strong security track record |

**Overfunding policy:** If the insurance fund exceeds 150% of the target, excess funds are redirected to the treasury for development, grants, or burned (if a token exists).

### 6.4 Drawdown Conditions

The insurance fund can only be drawn upon under the following conditions:

| Condition | Authorization Required | Timelock |
|---|---|---|
| **Bad debt coverage** | Automatic (smart contract) | None — immediate |
| **Circuit exploit reimbursement** | 3-of-5 multisig vote | 48-hour timelock |
| **Oracle failure compensation** | 3-of-5 multisig vote | 48-hour timelock |
| **Discretionary payout** | 4-of-5 multisig vote + community signal | 7-day timelock |

**Automatic bad debt coverage:** When a liquidation results in remaining debt that cannot be covered, the `PrivacyVault` automatically draws from the insurance fund contract to zero out the bad debt. This is the only fully automated drawdown.

### 6.5 Fund Management

| Aspect | Design |
|---|---|
| **Contract** | `InsuranceFund.sol` — standalone contract, not upgradeable |
| **Custody** | Contract holds funds directly (no external custody) |
| **Access control** | 3-of-5 multisig for manual drawdowns; PrivacyVault has automatic draw rights for bad debt |
| **Yield strategy** | Initially: none (idle funds). Future: low-risk yield (e.g., Morpho supply of stablecoins) with governance approval |
| **Asset denomination** | Holds the same tokens as user deposits (ETH, USDC, etc.) — no conversion to a single asset |
| **Audit** | Insurance fund contract audited alongside core protocol |

---

## 7. Token Model (Future Consideration)

> **Important:** This section describes a **potential future governance token**. No token is planned for launch. The protocol will operate without a token for at least the first 6-12 months. Token issuance will only occur if governance decentralization requires it.

### 7.1 Whether a Governance Token Is Needed

| Argument For | Argument Against |
|---|---|
| Decentralized governance of fee parameters | Adds regulatory complexity (securities classification risk) |
| Align long-term incentives (relayers, users, team) | Early token launch distracts from product-market fit |
| Fee discount mechanism for committed users | Token price volatility creates governance instability |
| Staking collateral for relayers and liquidation bots | Multisig governance is sufficient for early phase |
| Community ownership and participation | Token speculation attracts short-term actors |

**Recommendation:** Launch without a token. Introduce a governance token only after achieving $10M+ TVL and demonstrating product-market fit. Use a multisig for all governance decisions during the initial phase.

### 7.2 If a Token Is Introduced: PRIV Token Design

**Token name:** PRIV (Privacy Protocol Governance Token)

#### 7.2.1 Token Utility

| Utility | Mechanism |
|---|---|
| **Governance** | Vote on fee parameters, protocol upgrades, insurance fund usage, new adapter approvals |
| **Fee discounts** | Stake PRIV to receive up to 50% reduction on deposit and borrow fees |
| **Relayer staking** | Relayers must stake PRIV to be authorized; stake slashed for misbehavior |
| **Liquidation bot staking** | Liquidation bots stake PRIV for priority access to liquidation key shards |
| **Insurance fund staking** | Stake PRIV into insurance fund for additional yield (risk-bearing) |

#### 7.2.2 Token Distribution

| Allocation | Percentage | Tokens | Vesting |
|---|---|---|---|
| Community treasury | 30% | 300,000,000 | Governed by DAO; no vesting |
| Team & contributors | 20% | 200,000,000 | 4-year vesting, 1-year cliff |
| Early investors | 15% | 150,000,000 | 3-year vesting, 6-month cliff |
| Ecosystem grants | 15% | 150,000,000 | Distributed over 4 years |
| Retroactive airdrop | 10% | 100,000,000 | Immediate for early users |
| Relayer/liquidator incentives | 5% | 50,000,000 | Distributed over 3 years |
| Advisory & partnerships | 5% | 50,000,000 | 2-year vesting, 6-month cliff |
| **Total supply** | **100%** | **1,000,000,000** | — |

#### 7.2.3 Vesting Schedule

```
Token Unlock Schedule (Cumulative %)
──────────────────────────────────────

100% ─────────────────────────────────────────────── ╱
                                                   ╱
 75% ──────────────────────────────────────── ╱───
                                            ╱
 50% ───────────────────────────── ╱────────
                                 ╱
 25% ──────────── ╱─────────────
               ╱
  0% ─────────
      │    │    │    │    │    │    │    │
      0   6mo  1yr  1.5  2yr  2.5  3yr  4yr

      ↑         ↑              ↑         ↑
   Airdrop  Team cliff     Investor   Team fully
   (10%)    unlocks        fully      vested
                           vested
```

#### 7.2.4 Vote-Escrow Model (vePRIV)

Inspired by Curve's veCRV, PRIV holders can lock tokens for 1 week to 4 years to receive vePRIV:

```
vePRIV balance = PRIV_locked * (lock_duration / max_lock_duration)

Example:
  Lock 1,000 PRIV for 4 years → 1,000 vePRIV
  Lock 1,000 PRIV for 1 year  →   250 vePRIV
  Lock 1,000 PRIV for 1 week  →     4.8 vePRIV

vePRIV grants:
  - Governance voting weight (1 vePRIV = 1 vote)
  - Fee discount tier (based on vePRIV balance)
  - Share of protocol revenue (optional; if fee-sharing is enabled)
```

| vePRIV Balance | Fee Discount |
|---|---|
| 0 - 999 | 0% |
| 1,000 - 9,999 | 10% |
| 10,000 - 99,999 | 25% |
| 100,000+ | 50% |

### 7.3 Path to Decentralization Without a Token

If no token is introduced, governance decentralization follows this path:

| Phase | Governance Model | Timeline |
|---|---|---|
| **1. Founder control** | Single-signer admin | Months 0-3 |
| **2. Multisig** | 3-of-5 Gnosis Safe (team + advisors) | Months 3-6 |
| **3. Expanded multisig** | 5-of-9 (team + community members + partners) | Months 6-12 |
| **4. Optimistic governance** | Proposals auto-execute after timelock unless vetoed by multisig | Months 12-18 |
| **5. Full DAO** | Token-based governance (if token introduced) or continued multisig with formal constitution | 18+ months |

---

## 8. Revenue Projections

### 8.1 Revenue Model by TVL Scenario

Assumptions:
- Monthly deposit volume = 10% of TVL (organic growth + churn)
- Monthly borrow volume = 15% of TVL
- Monthly liquidation volume = 2% of TVL (average across market conditions)
- Average relayed transactions per $1M TVL = 100/month
- Relayer fee = $0.50 average

```python
def annual_revenue_projection(
    tvl: float,
    deposit_fee_bps: float = 10,
    borrow_fee_bps: float = 5,
    monthly_deposit_pct: float = 0.10,
    monthly_borrow_pct: float = 0.15,
    monthly_liquidation_pct: float = 0.02,
    liquidation_bonus_pct: float = 0.05,
    protocol_share_of_bonus_pct: float = 0.10,
    relayer_txs_per_million_tvl: int = 100,
    avg_relayer_fee_usd: float = 0.50,
) -> dict:
    """Project annual revenue for a given TVL level."""

    # Protocol fee revenue
    annual_deposit_volume = tvl * monthly_deposit_pct * 12
    deposit_fee_rev = annual_deposit_volume * (deposit_fee_bps / 10_000)

    annual_borrow_volume = tvl * monthly_borrow_pct * 12
    borrow_fee_rev = annual_borrow_volume * (borrow_fee_bps / 10_000)

    protocol_fee_rev = deposit_fee_rev + borrow_fee_rev

    # Liquidation bonus protocol share
    annual_liquidation_volume = tvl * monthly_liquidation_pct * 12
    annual_bonus = annual_liquidation_volume * liquidation_bonus_pct
    liquidation_rev = annual_bonus * protocol_share_of_bonus_pct

    # Relayer revenue (earned by relayer, not protocol — shown for completeness)
    tvl_millions = tvl / 1_000_000
    annual_relay_txs = tvl_millions * relayer_txs_per_million_tvl * 12
    relayer_rev = annual_relay_txs * avg_relayer_fee_usd

    total_protocol_rev = protocol_fee_rev + liquidation_rev
    insurance_allocation = protocol_fee_rev * 0.20
    treasury_net = total_protocol_rev - insurance_allocation

    return {
        "tvl": tvl,
        "deposit_fee_rev": deposit_fee_rev,
        "borrow_fee_rev": borrow_fee_rev,
        "protocol_fee_rev": protocol_fee_rev,
        "liquidation_rev": liquidation_rev,
        "total_protocol_rev": total_protocol_rev,
        "insurance_allocation": insurance_allocation,
        "treasury_net": treasury_net,
        "relayer_rev_total": relayer_rev,  # Earned by relayers, not protocol
    }


# Generate projections
tvl_scenarios = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000]
```

| TVL | Deposit Fee Rev | Borrow Fee Rev | Protocol Fee Total | Liquidation Rev | Total Protocol Rev | Insurance (20%) | Treasury Net | Relayer Rev (external) |
|---|---|---|---|---|---|---|---|---|
| **$1M** | $1,200 | $900 | $2,100 | $1,200 | $3,300 | $420 | $2,880 | $600 |
| **$10M** | $12,000 | $9,000 | $21,000 | $12,000 | $33,000 | $4,200 | $28,800 | $6,000 |
| **$100M** | $120,000 | $90,000 | $210,000 | $120,000 | $330,000 | $42,000 | $288,000 | $60,000 |
| **$1B** | $1,200,000 | $900,000 | $2,100,000 | $1,200,000 | $3,300,000 | $420,000 | $2,880,000 | $600,000 |

### 8.2 Cost Structure

| Cost Category | Monthly (Early) | Monthly (Growth) | Monthly (Scale) | Notes |
|---|---|---|---|---|
| **Relayer infrastructure** | $550 | $900 | $2,700 | Cloud + RPC + Redis |
| **Indexer infrastructure** | $300 | $600 | $1,500 | Cloud + database |
| **Liquidation bot** | $200 | $500 | $1,000 | Compute + capital cost |
| **Security audits** | $4,167 | $8,333 | $16,667 | $50K-$200K/year amortized |
| **Development team** | $50,000 | $80,000 | $120,000 | 3-8 engineers |
| **Legal & compliance** | $5,000 | $10,000 | $15,000 | Ongoing counsel |
| **Bug bounty program** | $2,500 | $5,000 | $10,000 | Immunefi or equivalent |
| **Total monthly** | **$62,717** | **$105,333** | **$166,867** | — |
| **Total annual** | **$752,600** | **$1,264,000** | **$2,002,400** | — |

### 8.3 Break-Even Analysis

```python
def break_even_tvl(
    annual_cost: float,
    deposit_fee_bps: float = 10,
    borrow_fee_bps: float = 5,
    monthly_deposit_pct: float = 0.10,
    monthly_borrow_pct: float = 0.15,
    monthly_liquidation_pct: float = 0.02,
    liquidation_bonus_pct: float = 0.05,
    protocol_share_of_bonus: float = 0.10,
    insurance_pct: float = 0.20,
) -> float:
    """Calculate the TVL needed to break even given annual costs."""

    # Revenue per $1 of TVL per year
    deposit_rev_per_dollar = monthly_deposit_pct * 12 * (deposit_fee_bps / 10_000)
    borrow_rev_per_dollar = monthly_borrow_pct * 12 * (borrow_fee_bps / 10_000)
    liq_rev_per_dollar = monthly_liquidation_pct * 12 * liquidation_bonus_pct * protocol_share_of_bonus

    gross_rev_per_dollar = deposit_rev_per_dollar + borrow_rev_per_dollar + liq_rev_per_dollar
    net_rev_per_dollar = gross_rev_per_dollar * (1 - insurance_pct)  # After insurance allocation

    return annual_cost / net_rev_per_dollar


# Early stage break-even
be_early = break_even_tvl(annual_cost=752_600)
# Result: ~$285M TVL needed for early-stage cost structure

# Interpretation: At current fee levels, the protocol needs ~$285M TVL to cover
# full operational costs (including team salaries). However, pre-revenue funding
# (investment) covers costs until scale is reached.

# Revenue-only break-even (excluding team salaries, just infrastructure + audits):
be_infra = break_even_tvl(annual_cost=86_600)  # Infra + audits only
# Result: ~$33M TVL for infrastructure-only break-even
```

**Key insight:** The protocol is not self-sustaining at small TVL with thin fees. This is intentional — the privacy premium must remain low to attract users. Pre-revenue funding covers the gap until scale is reached. At $100M TVL, the protocol generates $288K/year in net treasury revenue after insurance allocation, which covers infrastructure but not a full team. At $1B TVL, the protocol is fully self-sustaining.

### 8.4 Sensitivity Analysis

| Variable | Base Case | Pessimistic | Optimistic | Impact on Break-Even TVL |
|---|---|---|---|---|
| Deposit fee | 10 bps | 5 bps | 15 bps | +100% / -33% |
| Monthly deposit turnover | 10% | 5% | 20% | +100% / -50% |
| Monthly borrow volume | 15% | 5% | 25% | +60% / -25% |
| Liquidation frequency | 2%/month | 0.5%/month | 5%/month | +15% / -8% |
| Gas price (Monad) | 25 gwei | 100 gwei | 5 gwei | Minimal (affects relayers, not protocol) |
| MON price | $20 | $5 | $100 | Minimal (fees denominated in collateral) |

**Worst case (all pessimistic):** Break-even TVL increases to ~$1.2B. The protocol would need significant external funding to survive.

**Best case (all optimistic):** Break-even TVL drops to ~$40M. The protocol becomes self-sustaining relatively quickly.

---

## 9. Fee Parameter Tables

### 9.1 Master Fee Parameter Table

| # | Parameter | Default Value | Min | Max (Hardcoded) | Who Can Change | Impact If Changed |
|---|---|---|---|---|---|---|
| 1 | `protocolFeeBps` (deposit) | 10 bps | 0 | 50 bps | Governance (multisig) | Revenue; user cost; competitiveness |
| 2 | `borrowFeeBps` | 5 bps | 0 | 25 bps | Governance (multisig) | Revenue; borrower cost |
| 3 | `withdrawFeeBps` | 0 bps | 0 | 10 bps | Governance (multisig) | User friction; discourage exits |
| 4 | `minFees[OP_BORROW]` | 0.001 MON | 0 | 0.1 MON | Admin | Relayer spam protection |
| 5 | `minFees[OP_REPAY]` | 0.001 MON | 0 | 0.1 MON | Admin | Relayer spam protection |
| 6 | `minFees[OP_WITHDRAW]` | 0.001 MON | 0 | 0.1 MON | Admin | Relayer spam protection |
| 7 | `minFees[OP_LIQUIDATE]` | 0.001 MON | 0 | 0.1 MON | Admin | Liquidation bot spam protection |
| 8 | `feeMultiplier` (relayer config) | 1.10 (10%) | 1.00 | 2.00 | Relayer operator | Relayer profitability; user cost |
| 9 | `minFeeUsd` (relayer config) | $0.25 | $0.00 | $5.00 | Relayer operator | Relayer minimum revenue |
| 10 | `liquidationBonus` (per asset) | 5% (0.05e18) | 1% | 15% | Adapter (reads from underlying protocol) | Liquidator incentive; liquidated user penalty |
| 11 | `CLOSE_FACTOR` | 50% (0.5e18) | 10% | 100% | Hardcoded | Liquidation aggressiveness |
| 12 | `insuranceFundPct` (of protocol fees) | 20% | 10% | 50% | Governance (multisig) | Insurance fund growth; treasury revenue |
| 13 | `bonusToInsurancePct` | 10% | 0% | 25% | Governance (multisig) | Insurance from liquidations; liquidator net reward |
| 14 | `feeRecipient` | Treasury multisig | — | — | Governance (multisig) | Where fees go |
| 15 | `earlyAdopterWaiver` | true | — | — | Admin (time-limited) | User acquisition |
| 16 | `largeDepositThreshold` | 100 ETH | 10 ETH | 1000 ETH | Governance | Who gets the large-depositor discount |

### 9.2 Launch Parameters vs Long-Term Targets

| Parameter | Launch (Month 0-6) | Growth (Month 6-12) | Mature (12+ months) |
|---|---|---|---|
| Deposit fee | 0 bps (waived) | 5 bps | 10 bps |
| Borrow fee | 0 bps (waived) | 3 bps | 5 bps |
| Relayer markup | 1.05 (5%) | 1.10 (10%) | Market-determined |
| Insurance allocation | 50% (aggressive build) | 30% | 20% |
| Liquidation bonus protocol share | 5% | 8% | 10% |
| Deposit cap | $100K | $1M | $10M → Unlimited |

**Rationale:** Launch with zero protocol fees to maximize user acquisition. Gradually introduce fees as the protocol proves reliability and users develop stickiness. Insurance fund allocation starts high to build reserves quickly during the highest-risk phase.

---

## 10. Competitive Analysis

### 10.1 Fee Comparison Table

| Protocol | Type | Deposit Fee | Borrow Fee | Relayer/Gas Fee | Liquidation Bonus | Privacy Level | Chain |
|---|---|---|---|---|---|---|---|
| **This Protocol** | Privacy middleware (lending) | 10 bps | 5 bps | ~$0.50/tx | 5% (aligned with underlying) | Full (ZK) | Monad |
| **Direct Morpho V2** | Lending | 0 | 0 | User pays gas (~$0.20) | 5% | None | Monad |
| **Direct Curvance** | Lending | 0 | 0 | User pays gas (~$0.20) | 5-10% | None | Monad |
| **Tornado Cash** | Transfer mixer | 0 | N/A | Relayer ~0.1-0.5% | N/A | Full (ZK) | Ethereum |
| **Railgun** | Privacy DeFi | 0.25% (shield) | N/A (swaps, not lending) | Relayer ~$2-5 | N/A | Full (ZK) | Multi-chain |
| **Aztec Connect** (deprecated) | Privacy DeFi bridge | 0 | Variable | Rollup batch (~$5-10) | N/A | Full (ZK) | Ethereum L2 |
| **Elusiv** (Solana) | Privacy transfers | 0 | N/A | ~$0.01 | N/A | Partial | Solana |

### 10.2 Privacy Premium Analysis

| User Profile | Direct Morpho Annual Cost | Privacy Middleware Annual Cost | Privacy Premium | Premium as % of Yield |
|---|---|---|---|---|
| **Small retail** ($10K, 2 borrows/yr) | ~$2 (gas) | ~$26 (fees + relayer) | $24 | 0.60% of 4% yield |
| **Medium user** ($100K, 4 borrows/yr) | ~$5 (gas) | ~$212 (fees + relayer) | $207 | 0.05% of 4% yield |
| **Whale** ($1M, 6 borrows/yr) | ~$10 (gas) | ~$1,530 (fees + relayer) | $1,520 | 0.004% of 4% yield |
| **Institution** ($10M, 12 borrows/yr) | ~$20 (gas) | ~$13,060 (fees + relayer) | $13,040 | 0.003% of 4% yield |

**Conclusion:** The privacy premium is **regressive in absolute terms** (larger users pay more) but **progressive as a percentage of yield** (larger users pay a smaller fraction). For institutions managing $10M+, a 0.003% cost for complete position privacy is highly compelling — this is the core value proposition.

### 10.3 Competitive Positioning

The protocol's fee competitiveness rests on three pillars:

1. **Lower than Railgun's shield fee** (10 bps vs 25 bps) — Railgun charges 0.25% on shielding, which is 2.5x our deposit fee.

2. **Full lending support** — Tornado Cash and Railgun do not natively support lending operations. Users would need to shield funds, transfer, unshield, and then interact with lending protocols separately, which destroys privacy through linkability.

3. **Monad cost advantage** — Monad's high throughput and low gas costs make relayer fees ~10x cheaper than equivalent operations on Ethereum mainnet.

### 10.4 User Acquisition Strategy

| Strategy | Fee Mechanism | Target Segment |
|---|---|---|
| **Zero-fee launch period** | Waive all protocol fees for 90 days | Early adopters, DeFi power users |
| **Referral program** | 25% fee rebate for referred users (30 days) | Network growth |
| **Institutional partnerships** | Custom fee schedules via whitelist | Funds, DAOs, treasuries |
| **Ecosystem grants** | Monad Foundation grant to subsidize gas | All users during bootstrap |

---

## 11. Economic Security Analysis

### 11.1 How Fees Create Economic Security

Fees serve as more than revenue — they are a security mechanism:

| Fee Type | Security Function |
|---|---|
| **Protocol fees → Insurance fund** | Covers bad debt, circuit exploits, oracle failures |
| **Relayer fees → Relayer incentive** | Ensures transaction liveness (no censorship) |
| **Liquidation bonus → Liquidator incentive** | Ensures protocol solvency (unhealthy positions cleared) |
| **Deposit fee → Griefing resistance** | Makes Merkle tree filling attacks expensive |

### 11.2 Game Theory: Why Rational Actors Participate

**Depositors:**

```
Expected value of depositing via privacy middleware:

EV = yield_from_lending
   - deposit_fee (one-time)
   - borrow_fees (per borrow)
   - relayer_fees (per operation)
   + privacy_value (subjective; avoids MEV, liquidation hunting, competitive intelligence)
   + MEV_protection_value (avoidable losses from front-running)
   - insurance_risk (probability of bad debt socialization)

For a depositor to participate: EV > yield_from_direct_protocol_usage

This holds when:
  privacy_value + MEV_protection_value > total_fees + insurance_risk
```

For institutional users, `privacy_value` is very high (competitive intelligence protection alone may be worth 10-50 bps). For retail users, `MEV_protection_value` drives the equation (avoid sandwich attacks on large borrows).

**Relayers:**

```
Relayer participation condition:
  monthly_fee_revenue > monthly_gas_cost + monthly_infrastructure_cost

At 61+ transactions/day with $0.50 fee and $0.20 gas cost:
  Relayer is profitable.

Relayer misbehavior disincentive:
  - Misbehaving relayer is removed from whitelist (loss of future revenue)
  - Cannot steal funds (proof is bound to relayer_address and amounts are fixed)
  - Cannot front-run (recipient and amounts are ZK-proven)
```

**Liquidation bots:**

```
Liquidation bot participation condition:
  liquidation_bonus * (1 - protocol_share) > gas_cost + capital_opportunity_cost

At 5% bonus, 10% protocol share, $2 gas:
  Minimum profitable liquidation size = $2 / (0.05 * 0.90) = $44.44
  Any liquidation above ~$45 is profitable.
```

### 11.3 Attack Cost vs Reward Analysis

Cross-referencing with the Threat Model (Section 9.2):

| Attack | Capital Required | Expected Profit | Insurance Fund Coverage | Net Attacker Reward |
|---|---|---|---|---|
| Oracle manipulation | Flash loan ($0) | Up to TVL | Partial (after TWAP mitigation, residual risk is low) | Near $0 (TWAP prevents) |
| Circuit exploit | $0 (just gas) | Up to TVL | Full (up to fund size; then socialized) | TVL minus insurance fund |
| Admin key compromise | Social engineering | Up to TVL | N/A (admin is the attacker) | TVL (mitigated by timelock) |
| Liquidation front-running | Capital for liquidation | ~5% of liquidated amount | N/A (not a protocol loss) | Marginal (privacy prevents knowing targets) |

**Key insight:** The insurance fund is the last line of defense. The fund must grow proportionally with TVL. At 2% of TVL, the fund covers any single exploit up to 2% of deposits. Combining the insurance fund with deposit caps during early phases limits maximum loss.

### 11.4 MEV Considerations in Fee Design

Privacy middleware inherently reduces MEV extraction compared to transparent DeFi:

| MEV Type | Transparent DeFi Risk | Privacy Middleware Risk | Reason |
|---|---|---|---|
| Sandwich attacks on borrows | High | None | Borrow amount and recipient are fixed in ZK proof; cannot be front-run |
| Liquidation MEV | High | Low | Position data is encrypted; liquidation bots use threshold decryption |
| Oracle front-running | Medium | Same | Oracle prices are still on-chain; privacy doesn't help here |
| Relayer MEV | N/A | Low | Relayer address is bound in proof; cannot redirect |

**Remaining MEV vector:** The relayer could observe that a liquidation proof is being submitted and race to submit their own liquidation proof for the same position. Mitigation: the liquidation proof's nullifier is unique — only one liquidation can succeed per note.

### 11.5 Fee Manipulation Attacks and Mitigations

| Attack | Description | Mitigation |
|---|---|---|
| **Fee griefing** | Attacker submits many transactions with minimum fee, congesting the relayer queue | Relayer enforces `minFeeUsd`; rate limiting per IP |
| **Fee front-running** | Observer sees a transaction with a high fee and front-runs to capture the fee | Proof is bound to `relayer_address`; cannot be used by another relayer |
| **Fee oracle manipulation** | If fee calculation depends on an oracle, attacker manipulates the oracle to reduce fees | Fee is set by the relayer, not derived from oracles; oracle only used for collateral conversion |
| **Dust fee attack** | Attacker creates many notes with nearly zero collateral, making relayer fee deduction impossible | Minimum denomination enforced at deposit time; minimum relayer fee enforced in Relayer.sol |
| **Fee parameter governance attack** | Attacker gains governance control and sets fees to 0, draining the treasury | Hardcoded minimum fee floors; timelock on governance changes; multisig requires 3-of-5 |

---

## 12. Fee Implementation Details

### 12.1 Smart Contract Fee Collection (Solidity Pseudocode)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title FeeCollector
/// @notice Handles protocol fee collection, insurance fund allocation, and relayer payments
contract FeeCollector is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // --- Fee Configuration ---
    uint256 public depositFeeBps;       // e.g., 10 = 0.10%
    uint256 public borrowFeeBps;        // e.g., 5 = 0.05%
    uint256 public constant MAX_DEPOSIT_FEE_BPS = 50;   // 0.50% ceiling
    uint256 public constant MAX_BORROW_FEE_BPS = 25;    // 0.25% ceiling
    uint256 public constant BPS_DENOMINATOR = 10_000;

    // --- Insurance Fund ---
    uint256 public insuranceFundPct;    // % of protocol fees -> insurance (e.g., 20 = 20%)
    uint256 public bonusToInsurancePct; // % of liquidation bonus -> insurance (e.g., 10 = 10%)
    address public insuranceFund;

    // --- Recipients ---
    address public feeRecipient;        // Treasury multisig
    address public owner;

    // --- Fee Accounting ---
    mapping(address => uint256) public totalFeesCollected;       // token => total
    mapping(address => uint256) public totalInsuranceAllocated;  // token => total
    mapping(address => uint256) public totalRelayerPaid;         // token => total

    // --- Events ---
    event ProtocolFeeCollected(
        address indexed token,
        uint256 amount,
        uint256 toTreasury,
        uint256 toInsurance
    );

    event RelayerFeePaid(
        address indexed relayer,
        address indexed token,
        uint256 amount
    );

    event LiquidationBonusSplit(
        address indexed liquidator,
        address indexed token,
        uint256 totalBonus,
        uint256 liquidatorShare,
        uint256 insuranceShare
    );

    // --- Errors ---
    error FeeTooHigh(uint256 provided, uint256 maximum);
    error Unauthorized();

    // =========================================================================
    // Deposit Fee Collection
    // =========================================================================

    /// @notice Collect protocol fee on deposit. Called by PrivacyVault.deposit().
    /// @param token The deposited token address.
    /// @param grossAmount The full deposit amount before fee.
    /// @return netAmount The amount after fee deduction (used for note creation).
    function collectDepositFee(
        address token,
        uint256 grossAmount
    ) external nonReentrant returns (uint256 netAmount) {
        uint256 fee = (grossAmount * depositFeeBps) / BPS_DENOMINATOR;
        netAmount = grossAmount - fee;

        if (fee > 0) {
            // Split between treasury and insurance
            uint256 toInsurance = (fee * insuranceFundPct) / 100;
            uint256 toTreasury = fee - toInsurance;

            IERC20(token).safeTransfer(feeRecipient, toTreasury);
            IERC20(token).safeTransfer(insuranceFund, toInsurance);

            totalFeesCollected[token] += fee;
            totalInsuranceAllocated[token] += toInsurance;

            emit ProtocolFeeCollected(token, fee, toTreasury, toInsurance);
        }

        return netAmount;
    }

    // =========================================================================
    // Relayer Fee Payment
    // =========================================================================

    /// @notice Pay relayer fee from vault holdings. Called after proof verification.
    /// @param relayer The relayer's address (from proof public inputs).
    /// @param token The collateral token.
    /// @param amount The fee amount (from proof public inputs).
    function payRelayerFee(
        address relayer,
        address token,
        uint256 amount
    ) external nonReentrant {
        // Fee amount was already validated in the ZK proof:
        //   relayer_fee <= max_relayer_fee
        //   new_note.amount = old_note.amount - relayer_fee
        // The on-chain contract trusts the verified proof's public inputs.

        IERC20(token).safeTransfer(relayer, amount);
        totalRelayerPaid[token] += amount;

        emit RelayerFeePaid(relayer, token, amount);
    }

    // =========================================================================
    // Liquidation Bonus Split
    // =========================================================================

    /// @notice Split liquidation bonus between liquidator and insurance fund.
    /// @param liquidator The liquidator's address.
    /// @param token The seized collateral token.
    /// @param totalBonus The total liquidation bonus amount.
    function splitLiquidationBonus(
        address liquidator,
        address token,
        uint256 totalBonus
    ) external nonReentrant {
        uint256 toInsurance = (totalBonus * bonusToInsurancePct) / 100;
        uint256 toLiquidator = totalBonus - toInsurance;

        IERC20(token).safeTransfer(liquidator, toLiquidator);
        IERC20(token).safeTransfer(insuranceFund, toInsurance);

        totalInsuranceAllocated[token] += toInsurance;

        emit LiquidationBonusSplit(
            liquidator, token, totalBonus, toLiquidator, toInsurance
        );
    }

    // =========================================================================
    // Admin Functions
    // =========================================================================

    function setDepositFeeBps(uint256 newFee) external {
        if (msg.sender != owner) revert Unauthorized();
        if (newFee > MAX_DEPOSIT_FEE_BPS) revert FeeTooHigh(newFee, MAX_DEPOSIT_FEE_BPS);
        depositFeeBps = newFee;
    }

    function setBorrowFeeBps(uint256 newFee) external {
        if (msg.sender != owner) revert Unauthorized();
        if (newFee > MAX_BORROW_FEE_BPS) revert FeeTooHigh(newFee, MAX_BORROW_FEE_BPS);
        borrowFeeBps = newFee;
    }

    function setInsuranceFundPct(uint256 newPct) external {
        if (msg.sender != owner) revert Unauthorized();
        require(newPct >= 10 && newPct <= 50, "Must be 10-50%");
        insuranceFundPct = newPct;
    }
}
```

### 12.2 How Fees Interact with ZK Proofs

The ZK circuit enforces fee constraints without the smart contract needing to know the user's full position:

```
┌────────────────────────────────────────────────────────────────────┐
│                    ZK PROOF FEE CONSTRAINTS                        │
│                                                                    │
│   PRIVATE INPUTS (hidden):                                        │
│   ┌──────────────────────────────────────────────────────────┐    │
│   │  old_note.amount = 10.0 ETH                              │    │
│   │  old_note.debt   = 5,000 USDC                            │    │
│   │  old_note.owner  = hash(secret_key)                      │    │
│   └──────────────────────────────────────────────────────────┘    │
│                           │                                        │
│                           ▼                                        │
│   CIRCUIT CONSTRAINTS:                                            │
│   ┌──────────────────────────────────────────────────────────┐    │
│   │  1. new_note.amount = old_note.amount - relayer_fee       │    │
│   │     - borrow_fee_in_collateral                            │    │
│   │                                                           │    │
│   │  2. relayer_fee <= max_relayer_fee                        │    │
│   │     (User sets max_relayer_fee to prevent overcharging)   │    │
│   │                                                           │    │
│   │  3. health_factor(new_note) >= min_health_factor          │    │
│   │     (Fee deduction must not make position unhealthy)      │    │
│   │                                                           │    │
│   │  4. new_note.amount >= 0                                  │    │
│   │     (Cannot deduct more fees than collateral)             │    │
│   └──────────────────────────────────────────────────────────┘    │
│                           │                                        │
│                           ▼                                        │
│   PUBLIC OUTPUTS (visible on-chain):                              │
│   ┌──────────────────────────────────────────────────────────┐    │
│   │  new_commitment  = hash(new_note)                         │    │
│   │  nullifier       = hash(secret_key, old_commitment, action)│   │
│   │  relayer_address = 0xABC...                               │    │
│   │  relayer_fee     = 0.001 ETH                              │    │
│   │  max_relayer_fee = 0.005 ETH                              │    │
│   └──────────────────────────────────────────────────────────┘    │
│                                                                    │
│   The smart contract sees ONLY the public outputs.                │
│   It transfers relayer_fee to relayer_address and trusts the      │
│   proof that the fee was correctly deducted from the note.        │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

**Circuit constraint for fee bounds (Noir pseudocode):**

```noir
// Fee enforcement in borrow circuit

// Public inputs
relayer_fee: pub Field,
max_relayer_fee: pub Field,
borrow_fee: pub Field,       // Protocol borrow fee (computed off-chain, verified on-chain)

// Constraints
assert(relayer_fee as u64 <= max_relayer_fee as u64, "Relayer fee exceeds user cap");
assert(borrow_fee as u64 <= max_borrow_fee as u64, "Borrow fee exceeds protocol cap");

// State transition with fee deduction
let total_fee = relayer_fee + borrow_fee;
let new_amount = amount - total_fee;
assert(new_amount as u64 > 0, "Fees exceed available collateral");

// Health factor must remain valid after fee deduction
let collateral_value = new_amount * oracle_price_collateral;
let threshold_value = (collateral_value * liquidation_threshold) / SCALE;
assert(threshold_value >= debt_value, "Health factor too low after fees");
```

### 12.3 Fee Accounting and Transparency

Despite individual positions being private, aggregate fee data is fully transparent on-chain:

| Data Point | Visibility | Source |
|---|---|---|
| Total protocol fees collected (per token) | Public | `FeeCollector.totalFeesCollected[token]` |
| Total insurance fund balance | Public | `InsuranceFund.balance(token)` |
| Total relayer fees paid | Public | `FeeCollector.totalRelayerPaid[token]` |
| Individual fee per transaction | Public | Event logs (`ProtocolFeeCollected`, `RelayerFeePaid`) |
| Which user paid which fee | Private | Not linkable due to ZK proofs |
| Fee parameter values | Public | Contract state variables |
| Fee parameter change history | Public | Event logs (`FeeUpdated`) |

**Dashboard metrics (recommended):**

```python
# Fee accounting dashboard queries

def fee_dashboard_metrics(contract_events: list) -> dict:
    """Compute fee dashboard metrics from on-chain events."""

    total_protocol_fees = sum(e['amount'] for e in contract_events
                             if e['type'] == 'ProtocolFeeCollected')
    total_insurance = sum(e['toInsurance'] for e in contract_events
                         if e['type'] == 'ProtocolFeeCollected')
    total_relayer_fees = sum(e['amount'] for e in contract_events
                            if e['type'] == 'RelayerFeePaid')
    total_liq_insurance = sum(e['insuranceShare'] for e in contract_events
                              if e['type'] == 'LiquidationBonusSplit')
    total_liq_rewards = sum(e['liquidatorShare'] for e in contract_events
                            if e['type'] == 'LiquidationBonusSplit')

    return {
        "total_protocol_fees_usd": total_protocol_fees,
        "total_insurance_funded_usd": total_insurance + total_liq_insurance,
        "total_relayer_fees_usd": total_relayer_fees,
        "total_liquidation_rewards_usd": total_liq_rewards,
        "insurance_fund_utilization": "0%",   # Until first drawdown
        "avg_fee_per_deposit": total_protocol_fees / max(num_deposits, 1),
        "avg_relayer_fee": total_relayer_fees / max(num_relay_txs, 1),
    }
```

### 12.4 Fee Distribution Contract Design

```solidity
/// @title InsuranceFund
/// @notice Holds insurance reserves and handles automated bad debt coverage
contract InsuranceFund {
    using SafeERC20 for IERC20;

    address public immutable vault;      // PrivacyVault — can draw for bad debt
    address public governance;            // Multisig — can draw for exploit compensation

    uint256 public constant TIMELOCK_DURATION = 48 hours;

    // --- Pending withdrawals (timelocked) ---
    struct PendingWithdrawal {
        address token;
        uint256 amount;
        address recipient;
        uint256 executeAfter;
        bool executed;
    }

    PendingWithdrawal[] public pendingWithdrawals;

    // --- Events ---
    event BadDebtCovered(address indexed token, uint256 amount);
    event WithdrawalQueued(uint256 indexed id, address token, uint256 amount, uint256 executeAfter);
    event WithdrawalExecuted(uint256 indexed id);
    event FundsReceived(address indexed token, uint256 amount);

    // --- Errors ---
    error TimelockNotExpired(uint256 executeAfter, uint256 currentTime);
    error OnlyVault();
    error OnlyGovernance();
    error AlreadyExecuted();

    /// @notice Receive funds (from FeeCollector or direct deposit)
    function deposit(address token, uint256 amount) external {
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        emit FundsReceived(token, amount);
    }

    /// @notice Automated bad debt coverage — called by PrivacyVault
    /// @dev No timelock; immediate execution for protocol solvency
    function coverBadDebt(address token, uint256 amount) external {
        if (msg.sender != vault) revert OnlyVault();

        uint256 available = IERC20(token).balanceOf(address(this));
        uint256 covered = amount > available ? available : amount;

        IERC20(token).safeTransfer(vault, covered);
        emit BadDebtCovered(token, covered);
    }

    /// @notice Queue a governance withdrawal (timelocked)
    function queueWithdrawal(
        address token,
        uint256 amount,
        address recipient
    ) external returns (uint256 id) {
        if (msg.sender != governance) revert OnlyGovernance();

        id = pendingWithdrawals.length;
        pendingWithdrawals.push(PendingWithdrawal({
            token: token,
            amount: amount,
            recipient: recipient,
            executeAfter: block.timestamp + TIMELOCK_DURATION,
            executed: false
        }));

        emit WithdrawalQueued(id, token, amount, block.timestamp + TIMELOCK_DURATION);
    }

    /// @notice Execute a timelocked withdrawal
    function executeWithdrawal(uint256 id) external {
        PendingWithdrawal storage w = pendingWithdrawals[id];
        if (w.executed) revert AlreadyExecuted();
        if (block.timestamp < w.executeAfter)
            revert TimelockNotExpired(w.executeAfter, block.timestamp);

        w.executed = true;
        IERC20(w.token).safeTransfer(w.recipient, w.amount);

        emit WithdrawalExecuted(id);
    }

    /// @notice View total balance for a token
    function balance(address token) external view returns (uint256) {
        return IERC20(token).balanceOf(address(this));
    }
}
```

---

## Appendix A: Glossary

| Term | Definition |
|---|---|
| **bps** | Basis points. 1 bps = 0.01%. 100 bps = 1%. |
| **Close factor** | Maximum percentage of a position's debt that can be liquidated in a single transaction. |
| **Health factor** | Ratio of collateral value (adjusted by liquidation threshold) to debt value. < 1.0 triggers liquidation. |
| **Liquidation bonus** | Extra collateral a liquidator receives above the debt they repay, as incentive to liquidate. |
| **LTV** | Loan-to-Value ratio. Debt / Collateral value. |
| **Note** | A ZK commitment representing a user's position (collateral, debt, ownership proof). |
| **Nullifier** | A unique value derived from a note that prevents double-spending. |
| **Privacy premium** | The additional cost users pay for privacy compared to using the underlying protocol directly. |
| **Relayer** | An off-chain service that submits transactions on behalf of users, paying gas to preserve privacy. |
| **TVL** | Total Value Locked. The aggregate value of all assets deposited in the protocol. |
| **vePRIV** | Vote-escrowed PRIV token, obtained by locking PRIV for a time period, granting governance weight. |

## Appendix B: Revision History

| Version | Date | Changes |
|---|---|---|
| v0.1.0 | 2026-02-23 | Initial draft |
