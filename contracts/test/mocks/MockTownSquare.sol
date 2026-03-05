// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ISpokeController, TSAction} from "../../src/interfaces/ITownSquare.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title MockSpokeController
/// @notice Mock TownSquare SpokeController for testing the TownSquareAdapter.
/// @dev Simulates the SpokeController by tracking calls and performing simple token transfers.
///      For Deposit/Repay: pulls tokens from caller.
///      For Borrow/Withdraw: sends tokens to caller.
contract MockSpokeController is ISpokeController {
    error TransferFailed();
    error InsufficientBalance();

    struct ActionCall {
        TSAction action;
        address token;
        uint256 amount;
        uint256 gasLimit;
    }

    ActionCall[] public actionCalls;
    uint256 public callCount;

    function userActions(
        TSAction action,
        IERC20 token,
        uint256 amount,
        uint256 gasLimit
    ) external payable override {
        actionCalls.push(ActionCall({
            action: action,
            token: address(token),
            amount: amount,
            gasLimit: gasLimit
        }));
        callCount++;

        if (action == TSAction.Deposit || action == TSAction.Repay) {
            // Pull tokens from caller (adapter)
            bool success = token.transferFrom(msg.sender, address(this), amount);
            if (!success) revert TransferFailed();
        } else if (action == TSAction.Borrow || action == TSAction.Withdraw) {
            // Send tokens to caller (adapter)
            uint256 balance = token.balanceOf(address(this));
            if (balance < amount) revert InsufficientBalance();
            bool success = token.transfer(msg.sender, amount);
            if (!success) revert TransferFailed();
        }
    }

    /// @notice Returns the last action call details.
    function lastAction() external view returns (TSAction action, address token, uint256 amount, uint256 gasLimit) {
        ActionCall memory last = actionCalls[actionCalls.length - 1];
        return (last.action, last.token, last.amount, last.gasLimit);
    }
}
