// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title TeraRegistry
/// @notice Records the hashes of Tera monthly reports. Stores only hashes and the seal time, never business data.
/// @dev A recorded docId can never be overwritten, changed, or deleted. Ownership uses a two-step transfer
///      and cannot be renounced, because without an owner nobody could call `seal`.
contract TeraRegistry is Ownable2Step {
    struct Seal {
        bytes32 dataHash;
        bytes32 fileHash;
        uint64 sealedAt;
    }

    /// @dev keccak256(bytes(docId)) => Seal
    mapping(bytes32 => Seal) private _seals;

    /// @notice Emitted when a document is sealed.
    /// @param docKey keccak256(bytes(docId)), indexed for log filtering.
    /// @param docId Public document identifier.
    /// @param dataHash SHA-256 of the canonical report data.
    /// @param fileHash SHA-256 of the stored PDF bytes.
    /// @param sealedAt Block timestamp of the seal.
    event Sealed(bytes32 indexed docKey, string docId, bytes32 dataHash, bytes32 fileHash, uint64 sealedAt);

    /// @notice docId has already been sealed.
    error AlreadySealed();
    /// @notice dataHash or fileHash is zero.
    error EmptyHash();
    /// @notice docId is an empty string.
    error EmptyDocId();
    /// @notice Renouncing ownership is disabled.
    error RenounceDisabled();

    /// @param initialOwner The platform operational wallet (PLATFORM_ADDRESS). Must not be the zero address.
    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Records the hashes for a document. Owner only; each docId can be sealed exactly once.
    /// @param docId Public document identifier (non-empty).
    /// @param dataHash SHA-256 of the canonical report data (non-zero).
    /// @param fileHash SHA-256 of the stored PDF bytes (non-zero).
    function seal(string calldata docId, bytes32 dataHash, bytes32 fileHash) external onlyOwner {
        if (bytes(docId).length == 0) revert EmptyDocId();
        if (dataHash == bytes32(0) || fileHash == bytes32(0)) revert EmptyHash();

        bytes32 docKey = keccak256(bytes(docId));
        Seal storage s = _seals[docKey];
        if (s.sealedAt != 0) revert AlreadySealed();

        uint64 sealedAt = uint64(block.timestamp);
        s.dataHash = dataHash;
        s.fileHash = fileHash;
        s.sealedAt = sealedAt;

        emit Sealed(docKey, docId, dataHash, fileHash, sealedAt);
    }

    /// @notice Returns the recorded hashes for a document.
    /// @param docId Public document identifier.
    /// @return dataHash Recorded data hash (zero if not sealed).
    /// @return fileHash Recorded file hash (zero if not sealed).
    /// @return sealedAt Seal timestamp; 0 means the document is not recorded.
    function getSeal(string calldata docId)
        external
        view
        returns (bytes32 dataHash, bytes32 fileHash, uint64 sealedAt)
    {
        Seal storage s = _seals[keccak256(bytes(docId))];
        return (s.dataHash, s.fileHash, s.sealedAt);
    }

    /// @notice Disabled. Always reverts with RenounceDisabled (non-owners get OwnableUnauthorizedAccount).
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }
}
