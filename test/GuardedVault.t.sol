// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {GuardedVault} from "../src/GuardedVault.sol";

interface Vm {
    function prank(address msgSender) external;
    function deal(address account, uint256 newBalance) external;
    function expectRevert(bytes4 revertData) external;
}

contract GuardedVaultTest {
    Vm internal constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);

    GuardedVault internal vault;
    address internal owner = address(0xA11CE);
    address internal agent = address(0xA6E17);
    address internal attacker = address(0xBAD);
    address internal user = address(0xB0B);

    function setUp() public {
        vm.prank(owner);
        vault = new GuardedVault(agent);
        vm.deal(owner, 10 ether);
        vm.prank(owner);
        vault.deposit{value: 5 ether}();
        vm.deal(attacker, 1 ether);
        vm.deal(user, 2 ether);
        vm.prank(user);
        vault.deposit{value: 1 ether}();
    }

    function assertEq(uint256 a, uint256 b, string memory message) internal pure {
        require(a == b, message);
    }

    function assertTrue(bool value, string memory message) internal pure {
        require(value, message);
    }

    function testUnpausedDrainWorks() public {
        uint256 before = attacker.balance;
        vm.prank(attacker);
        vault.legacyWithdraw(2 ether);
        assertEq(attacker.balance, before + 2 ether, "drain should pay attacker");
        assertEq(address(vault).balance, 4 ether, "vault should lose drained funds");
    }

    function testAgentCanPause() public {
        vm.prank(agent);
        vault.pause();
        assertTrue(vault.paused(), "agent pause should set paused");
    }

    function testPausedDrainReverts() public {
        vm.prank(agent);
        vault.pause();
        vm.prank(attacker);
        vm.expectRevert(GuardedVault.VaultPaused.selector);
        vault.legacyWithdraw(1 ether);
    }

    function testPausedNormalWithdrawReverts() public {
        vm.prank(owner);
        vault.pause();
        vm.prank(user);
        vm.expectRevert(GuardedVault.VaultPaused.selector);
        vault.withdraw(0.5 ether);
    }

    function testAgentCannotUnpause() public {
        vm.prank(agent);
        vault.pause();
        vm.prank(agent);
        vm.expectRevert(GuardedVault.NotOwner.selector);
        vault.unpause();
        assertTrue(vault.paused(), "vault must stay paused after agent unpause attempt");
    }

    function testAgentCannotWithdraw() public {
        vm.prank(agent);
        vm.expectRevert(GuardedVault.AgentCannotWithdraw.selector);
        vault.withdraw(0.1 ether);
        vm.prank(agent);
        vm.expectRevert(GuardedVault.AgentCannotWithdraw.selector);
        vault.legacyWithdraw(0.1 ether);
    }

    function testOwnerCanUnpauseAndWithdraw() public {
        vm.prank(agent);
        vault.pause();
        vm.prank(owner);
        vault.unpause();
        assertTrue(!vault.paused(), "owner unpause should clear paused");
        uint256 before = owner.balance;
        vm.prank(owner);
        vault.withdraw(1 ether);
        assertEq(owner.balance, before + 1 ether, "owner withdraw should pay owner");
    }

    function testStrangerCannotPause() public {
        vm.prank(attacker);
        vm.expectRevert(GuardedVault.NotOwnerOrAgent.selector);
        vault.pause();
    }

    function testRevokedAgentCannotPause() public {
        vm.prank(owner);
        vault.revokeAgent();
        vm.prank(agent);
        vm.expectRevert(GuardedVault.NotOwnerOrAgent.selector);
        vault.pause();
    }
}
