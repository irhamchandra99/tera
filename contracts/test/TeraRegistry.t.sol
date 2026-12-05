// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {TeraRegistry} from "../src/TeraRegistry.sol";

contract TeraRegistryTest is Test {
    TeraRegistry internal registry;

    address internal owner = makeAddr("owner");
    address internal stranger = makeAddr("stranger");
    address internal newOwner = makeAddr("newOwner");

    string internal constant DOC_ID = "TR-2026-11-abc123";
    bytes32 internal constant DATA_HASH = keccak256("data");
    bytes32 internal constant FILE_HASH = keccak256("file");

    uint64 internal constant START_TIME = 1_796_000_000; // late 2026, a realistic non-zero timestamp

    event Sealed(bytes32 indexed docKey, string docId, bytes32 dataHash, bytes32 fileHash, uint64 sealedAt);

    function setUp() public {
        vm.warp(START_TIME);
        registry = new TeraRegistry(owner);
    }

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    function _seal(address caller, string memory docId, bytes32 dataHash, bytes32 fileHash) internal {
        vm.prank(caller);
        registry.seal(docId, dataHash, fileHash);
    }

    function _assertSeal(string memory docId, bytes32 dataHash, bytes32 fileHash, uint64 sealedAt) internal view {
        (bytes32 d, bytes32 f, uint64 t) = registry.getSeal(docId);
        assertEq(d, dataHash, "dataHash");
        assertEq(f, fileHash, "fileHash");
        assertEq(t, sealedAt, "sealedAt");
    }

    function _assertNotSealed(string memory docId) internal view {
        _assertSeal(docId, bytes32(0), bytes32(0), 0);
    }

    function _expectUnauthorized(address caller) internal {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, caller));
    }

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    function test_Constructor_SetsOwner() public view {
        assertEq(registry.owner(), owner);
        assertEq(registry.pendingOwner(), address(0));
    }

    function test_Constructor_RevertsOnZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new TeraRegistry(address(0));
    }

    // ---------------------------------------------------------------------
    // seal: success
    // ---------------------------------------------------------------------

    function test_Seal_ByOwner_StoresAndEmits() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit Sealed(keccak256(bytes(DOC_ID)), DOC_ID, DATA_HASH, FILE_HASH, START_TIME);

        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);

        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, uint64(block.timestamp));
        assertEq(uint256(START_TIME), block.timestamp);
    }

    function test_Seal_SealedAtFollowsBlockTimestamp() public {
        vm.warp(START_TIME + 12345);
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);
        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, START_TIME + 12345);
    }

    function test_Seal_DifferentDocIdsDoNotOverwrite() public {
        string memory docB = "TR-2026-11-def456";
        bytes32 dataB = keccak256("dataB");
        bytes32 fileB = keccak256("fileB");

        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);
        vm.warp(START_TIME + 60);
        _seal(owner, docB, dataB, fileB);

        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, START_TIME);
        _assertSeal(docB, dataB, fileB, START_TIME + 60);
    }

    function test_GetSeal_UnknownDocIdReturnsZero() public {
        _assertNotSealed("unknown");
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);
        _assertNotSealed("unknown");
        _assertNotSealed("");
    }

    // ---------------------------------------------------------------------
    // seal: rejections
    // ---------------------------------------------------------------------

    function test_Seal_RevertsForNonOwner() public {
        _expectUnauthorized(stranger);
        _seal(stranger, DOC_ID, DATA_HASH, FILE_HASH);
        _assertNotSealed(DOC_ID);
    }

    function test_Seal_RevertsOnEmptyDocId() public {
        vm.expectRevert(TeraRegistry.EmptyDocId.selector);
        _seal(owner, "", DATA_HASH, FILE_HASH);
    }

    function test_Seal_RevertsOnZeroDataHash() public {
        vm.expectRevert(TeraRegistry.EmptyHash.selector);
        _seal(owner, DOC_ID, bytes32(0), FILE_HASH);
        _assertNotSealed(DOC_ID);
    }

    function test_Seal_RevertsOnZeroFileHash() public {
        vm.expectRevert(TeraRegistry.EmptyHash.selector);
        _seal(owner, DOC_ID, DATA_HASH, bytes32(0));
        _assertNotSealed(DOC_ID);
    }

    function test_Seal_RevertsOnBothHashesZero() public {
        vm.expectRevert(TeraRegistry.EmptyHash.selector);
        _seal(owner, DOC_ID, bytes32(0), bytes32(0));
    }

    function test_Seal_RevertsWhenAlreadySealed_KeepsOldValue() public {
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);

        vm.warp(START_TIME + 1 days);
        vm.expectRevert(TeraRegistry.AlreadySealed.selector);
        _seal(owner, DOC_ID, keccak256("other data"), keccak256("other file"));

        // Same values again are rejected too.
        vm.expectRevert(TeraRegistry.AlreadySealed.selector);
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);

        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, START_TIME);
    }

    // ---------------------------------------------------------------------
    // seal: check order (onlyOwner, EmptyDocId, EmptyHash, AlreadySealed)
    // ---------------------------------------------------------------------

    function test_Order_NonOwnerCheckedBeforeEverything() public {
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);

        _expectUnauthorized(stranger);
        _seal(stranger, "", bytes32(0), bytes32(0));

        _expectUnauthorized(stranger);
        _seal(stranger, DOC_ID, DATA_HASH, FILE_HASH); // already sealed docId
    }

    function test_Order_EmptyDocIdBeforeEmptyHash() public {
        vm.expectRevert(TeraRegistry.EmptyDocId.selector);
        _seal(owner, "", bytes32(0), bytes32(0));
    }

    function test_Order_EmptyHashBeforeAlreadySealed() public {
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);

        vm.expectRevert(TeraRegistry.EmptyHash.selector);
        _seal(owner, DOC_ID, bytes32(0), FILE_HASH);

        vm.expectRevert(TeraRegistry.EmptyHash.selector);
        _seal(owner, DOC_ID, DATA_HASH, bytes32(0));
    }

    // ---------------------------------------------------------------------
    // Two-step ownership transfer
    // ---------------------------------------------------------------------

    function test_Transfer_OnlyOwnerCanStart() public {
        _expectUnauthorized(stranger);
        vm.prank(stranger);
        registry.transferOwnership(newOwner);
        assertEq(registry.pendingOwner(), address(0));
    }

    function test_Transfer_StartDoesNotMoveOwnership() public {
        vm.prank(owner);
        registry.transferOwnership(newOwner);

        assertEq(registry.owner(), owner);
        assertEq(registry.pendingOwner(), newOwner);

        // Old owner can still seal; pending owner cannot yet.
        _seal(owner, DOC_ID, DATA_HASH, FILE_HASH);
        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, START_TIME);

        _expectUnauthorized(newOwner);
        _seal(newOwner, "TR-other", DATA_HASH, FILE_HASH);
    }

    function test_Transfer_AcceptByNonPendingReverts() public {
        vm.prank(owner);
        registry.transferOwnership(newOwner);

        _expectUnauthorized(stranger);
        vm.prank(stranger);
        registry.acceptOwnership();

        // The current owner is not the pending owner either.
        _expectUnauthorized(owner);
        vm.prank(owner);
        registry.acceptOwnership();

        assertEq(registry.owner(), owner);
        assertEq(registry.pendingOwner(), newOwner);
    }

    function test_Transfer_AcceptMovesOwnership() public {
        vm.prank(owner);
        registry.transferOwnership(newOwner);
        vm.prank(newOwner);
        registry.acceptOwnership();

        assertEq(registry.owner(), newOwner);
        assertEq(registry.pendingOwner(), address(0));

        _seal(newOwner, DOC_ID, DATA_HASH, FILE_HASH);
        _assertSeal(DOC_ID, DATA_HASH, FILE_HASH, START_TIME);

        _expectUnauthorized(owner);
        _seal(owner, "TR-old-owner", DATA_HASH, FILE_HASH);
    }

    function test_Transfer_CancelWithZeroAddress() public {
        vm.startPrank(owner);
        registry.transferOwnership(newOwner);
        registry.transferOwnership(address(0));
        vm.stopPrank();

        assertEq(registry.owner(), owner);
        assertEq(registry.pendingOwner(), address(0));

        _expectUnauthorized(newOwner);
        vm.prank(newOwner);
        registry.acceptOwnership();

        assertEq(registry.owner(), owner);
    }

    // ---------------------------------------------------------------------
    // renounceOwnership
    // ---------------------------------------------------------------------

    function test_Renounce_ByOwnerReverts() public {
        vm.expectRevert(TeraRegistry.RenounceDisabled.selector);
        vm.prank(owner);
        registry.renounceOwnership();
        assertEq(registry.owner(), owner);
    }

    function test_Renounce_ByNonOwnerReverts() public {
        _expectUnauthorized(stranger);
        vm.prank(stranger);
        registry.renounceOwnership();
        assertEq(registry.owner(), owner);
    }

    // ---------------------------------------------------------------------
    // ETH
    // ---------------------------------------------------------------------

    function test_RejectsEther() public {
        vm.deal(stranger, 1 ether);
        vm.startPrank(stranger);

        (bool okPlain,) = address(registry).call{value: 1 wei}("");
        assertFalse(okPlain, "plain transfer accepted");

        (bool okData,) = address(registry).call{value: 1 wei}(hex"deadbeef");
        assertFalse(okData, "call with unknown data accepted");

        (bool okSeal,) = address(registry).call{value: 1 wei}(abi.encodeCall(TeraRegistry.getSeal, (DOC_ID)));
        assertFalse(okSeal, "value sent to non-payable function accepted");

        vm.stopPrank();
        assertEq(address(registry).balance, 0);
    }

    // ---------------------------------------------------------------------
    // Fuzz
    // ---------------------------------------------------------------------

    function _assumeValid(string memory docId, bytes32 dataHash, bytes32 fileHash) internal pure {
        uint256 len = bytes(docId).length;
        vm.assume(len > 0 && len <= 128);
        vm.assume(dataHash != bytes32(0) && fileHash != bytes32(0));
    }

    function testFuzz_SealThenGetSeal(string memory docId, bytes32 dataHash, bytes32 fileHash, uint64 ts) public {
        _assumeValid(docId, dataHash, fileHash);
        ts = uint64(bound(ts, 1, type(uint64).max));
        vm.warp(ts);

        vm.expectEmit(true, false, false, true, address(registry));
        emit Sealed(keccak256(bytes(docId)), docId, dataHash, fileHash, ts);
        _seal(owner, docId, dataHash, fileHash);

        _assertSeal(docId, dataHash, fileHash, ts);
    }

    function testFuzz_SecondSealSameDocIdReverts(
        string memory docId,
        bytes32 dataHash,
        bytes32 fileHash,
        bytes32 dataHash2,
        bytes32 fileHash2
    ) public {
        _assumeValid(docId, dataHash, fileHash);
        vm.assume(dataHash2 != bytes32(0) && fileHash2 != bytes32(0));
        vm.assume(dataHash2 != dataHash || fileHash2 != fileHash);

        _seal(owner, docId, dataHash, fileHash);

        vm.warp(START_TIME + 1);
        vm.expectRevert(TeraRegistry.AlreadySealed.selector);
        _seal(owner, docId, dataHash2, fileHash2);

        _assertSeal(docId, dataHash, fileHash, START_TIME);
    }

    function testFuzz_NonOwnerAlwaysRejected(address caller, string memory docId, bytes32 dataHash, bytes32 fileHash)
        public
    {
        vm.assume(caller != owner);

        _expectUnauthorized(caller);
        _seal(caller, docId, dataHash, fileHash);

        _assertNotSealed(docId);
    }
}
