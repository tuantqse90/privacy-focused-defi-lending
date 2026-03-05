// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title ITownSquare
/// @notice Minimal interface for TownSquare protocol on Monad, used by the TownSquareAdapter.
/// @dev TownSquare uses a Hub-and-Spoke architecture with Wormhole cross-chain messaging.
///      On Monad (spoke chain), the primary entry point is the SpokeController.
///      This is a minimal subset containing only the functions required by our adapter.

/// @notice Action enum matching TownSquare's HubSpokeStructs.Action.
enum TSAction {
    Deposit,        // 0
    Borrow,         // 1
    Withdraw,       // 2
    Repay,          // 3
    DepositNative,  // 4
    RepayNative,    // 5
    WithdrawNative, // 6
    BorrowNative    // 7
}

/// @notice Interface for TownSquare SpokeController — the user-facing entry point on spoke chains.
interface ISpokeController {
    /// @notice Executes a lending action (deposit, borrow, withdraw, repay) via Wormhole messaging.
    /// @param action The action to perform (Deposit, Borrow, Withdraw, Repay, etc.).
    /// @param token The ERC-20 token to interact with.
    /// @param amount The amount of tokens.
    /// @param gasLimit Gas limit for the cross-chain relay.
    function userActions(
        TSAction action,
        IERC20 token,
        uint256 amount,
        uint256 gasLimit
    ) external payable;
}

/// @notice Interface for TownSquare Hub — the central accounting layer (same-chain operations).
interface ITSHub {
    /// @notice Executes a lending action on the hub chain directly.
    /// @param action The action to perform.
    /// @param assetId The asset identifier (bytes32).
    /// @param amount The amount of tokens.
    function userActions(
        TSAction action,
        bytes32 assetId,
        uint256 amount
    ) external payable;

    /// @notice Returns vault amounts (deposits and borrows) for a given account and asset.
    /// @param vaultOwner The account address.
    /// @param assetId The asset identifier.
    /// @return depositAmount The deposited amount.
    /// @return borrowAmount The borrowed amount.
    function getVaultAmounts(address vaultOwner, bytes32 assetId)
        external
        view
        returns (uint256 depositAmount, uint256 borrowAmount);
}

/// @notice Interface for TownSquare PriceFeedManager — provides oracle prices.
interface ITSPriceFeedManager {
    /// @notice Returns the price of an asset.
    /// @param assetId The asset identifier (bytes32).
    /// @return price The asset price scaled to 18 decimals.
    function getPrice(bytes32 assetId) external view returns (uint256 price);
}

/// @notice Interface for TownSquare LoanController — manages risk parameters.
interface ITSLoanController {
    /// @notice Returns the liquidation threshold for an asset.
    /// @param assetId The asset identifier.
    /// @return The liquidation threshold (basis points).
    function getLiquidationThreshold(bytes32 assetId) external view returns (uint256);

    /// @notice Returns the liquidation bonus for an asset.
    /// @param assetId The asset identifier.
    /// @return The liquidation bonus (basis points).
    function getLiquidationBonus(bytes32 assetId) external view returns (uint256);

    /// @notice Returns the close factor.
    /// @return The close factor (basis points).
    function getCloseFactor() external view returns (uint256);
}
