// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/// @title ICurvance
/// @notice Minimal interface for Curvance protocol on Monad, used by the CurvanceAdapter.
/// @dev Curvance uses ERC-4626-based cTokens (collateral) and dTokens (debt).
///      This is a minimal subset containing only the functions required by our adapter.

/// @notice Interface for Curvance cToken (collateral token, ERC-4626 vault).
interface ICToken {
    /// @notice Deposits underlying assets and receives cToken shares.
    /// @param assets Amount of underlying to deposit.
    /// @param receiver Address that receives the cToken shares.
    /// @return shares Amount of cToken shares minted.
    function deposit(uint256 assets, address receiver) external returns (uint256 shares);

    /// @notice Withdraws underlying assets by burning cToken shares.
    /// @param assets Amount of underlying to withdraw.
    /// @param receiver Address that receives the underlying tokens.
    /// @param owner Address that owns the cToken shares being burned.
    /// @return shares Amount of cToken shares burned.
    function withdraw(uint256 assets, address receiver, address owner) external returns (uint256 shares);

    /// @notice Returns the underlying asset address.
    function asset() external view returns (address);
}

/// @notice Interface for Curvance dToken (debt token / borrowable market).
interface IDToken {
    /// @notice Borrows underlying assets from the lending pool.
    /// @param amount Amount of underlying to borrow.
    /// @param receiver Address that receives the borrowed tokens.
    function borrow(uint256 amount, address receiver) external;

    /// @notice Repays borrowed underlying assets.
    /// @param amount Amount of underlying to repay. Use type(uint256).max for full repayment.
    function repay(uint256 amount) external;

    /// @notice Returns the underlying asset address.
    function asset() external view returns (address);
}

/// @notice Interface for Curvance MarketManager — handles collateral posting and liquidation.
interface IMarketManager {
    /// @notice Posts (activates) cToken as collateral for borrowing.
    /// @param account The account posting collateral.
    /// @param cToken The cToken address to post as collateral.
    function postCollateral(address account, address cToken) external;

    /// @notice Liquidates an undercollateralised position.
    /// @param borrower The address of the position being liquidated.
    /// @param debtToken The dToken (borrowable) market where debt is repaid.
    /// @param collateralToken The cToken (collateral) market to seize from.
    /// @param debtAmount The amount of debt to repay.
    /// @return collateralSeized The amount of collateral tokens seized.
    function liquidate(
        address borrower,
        address debtToken,
        address collateralToken,
        uint256 debtAmount
    ) external returns (uint256 collateralSeized);
}
