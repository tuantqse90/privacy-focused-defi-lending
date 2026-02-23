"""Mock oracle prices and protocol parameters for testing.

All prices use 18-decimal fixed-point (1e18 = $1.00).
Liquidation threshold uses basis points (8250 = 82.50%).
"""

# Oracle prices (18-decimal fixed-point)
WETH_PRICE = 2000 * 10**18  # $2,000.00
USDC_PRICE = 1 * 10**18  # $1.00
WBTC_PRICE = 40000 * 10**18  # $40,000.00

# Protocol risk parameters (basis points, 10000 = 100%)
LIQUIDATION_THRESHOLD_BPS = 8250  # 82.50%
LIQUIDATION_BONUS_BPS = 500  # 5.00%
CLOSE_FACTOR_BPS = 5000  # 50.00%
BPS_DENOMINATOR = 10_000

# Deposit denominations (must match vault.setAllowedDenomination calls)
DEPOSIT_AMOUNT = 10**18  # 1 token (1e18 wei)
DEPOSIT_AMOUNT_SMALL = 10**17  # 0.1 token

# Protocol IDs
MORPHO_PROTOCOL_ID = 0
