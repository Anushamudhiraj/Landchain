// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title LandRegistry
 * @dev Multi-tier blockchain-based land registry with fog node verification
 * Based on: "Multi-Tier Blockchain-Based Land Registry Using Fog Computing"
 */
contract LandRegistry {
    address public owner;

    struct LandRecord {
        string landId;          // Unique land parcel ID
        string ownerName;
        string ownerAddress;
        uint256 area;           // in square meters
        string ipfsHash;        // IPFS CID of full document
        string merkleRoot;      // Merkle root hash from Module 2
        bool isLeased;
        address leasedTo;
        uint256 timestamp;
        bool verified;          // Fog node verified
        string[] neighboringIds; // Adjacent land parcel IDs
    }

    struct TransferRecord {
        string landId;
        address from;
        address to;
        uint256 timestamp;
        string txNote;
    }

    // landId => LandRecord
    mapping(string => LandRecord) public landRecords;
    // wallet => landIds[]
    mapping(address => string[]) public ownerLands;
    // landId => transfer history
    mapping(string => TransferRecord[]) public transferHistory;

    string[] public allLandIds;

    event LandRegistered(string indexed landId, address indexed registeredBy, string ipfsHash);
    event LandTransferred(string indexed landId, address indexed from, address indexed to);
    event LandLeased(string indexed landId, address indexed leasedTo);
    event LeaseRevoked(string indexed landId);
    event LandVerified(string indexed landId, address verifiedBy);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not contract owner");
        _;
    }

    modifier landExists(string memory landId) {
        require(bytes(landRecords[landId].landId).length > 0, "Land record not found");
        _;
    }

    modifier onlyLandOwner(string memory landId) {
        require(
            keccak256(bytes(landRecords[landId].ownerAddress)) == keccak256(bytes(toAsciiString(msg.sender))),
            "Not the land owner"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /**
     * @dev Register a new land parcel (called after fog node verification)
     */
    function registerLand(
        string memory landId,
        string memory _ownerName,
        string memory _ownerAddress,
        uint256 _area,
        string memory _ipfsHash,
        string memory _merkleRoot,
        string[] memory _neighboringIds
    ) public {
        require(bytes(landRecords[landId].landId).length == 0, "Land already registered");

        landRecords[landId] = LandRecord({
            landId: landId,
            ownerName: _ownerName,
            ownerAddress: _ownerAddress,
            area: _area,
            ipfsHash: _ipfsHash,
            merkleRoot: _merkleRoot,
            isLeased: false,
            leasedTo: address(0),
            timestamp: block.timestamp,
            verified: false,
            neighboringIds: _neighboringIds
        });

        ownerLands[msg.sender].push(landId);
        allLandIds.push(landId);

        emit LandRegistered(landId, msg.sender, _ipfsHash);
    }

    /**
     * @dev Fog node marks a land record as verified (Module 3 - Validator)
     */
    function verifyLand(string memory landId) public onlyOwner landExists(landId) {
        landRecords[landId].verified = true;
        emit LandVerified(landId, msg.sender);
    }

    /**
     * @dev Transfer land ownership
     */
    function transferLand(
        string memory landId,
        address newOwner,
        string memory newOwnerName,
        string memory newOwnerAddress,
        string memory txNote
    ) public landExists(landId) {
        LandRecord storage record = landRecords[landId];
        require(record.verified, "Land not verified yet");
        require(!record.isLeased, "Land is currently leased");

        address previousOwner = msg.sender;

        // Update record
        record.ownerName = newOwnerName;
        record.ownerAddress = newOwnerAddress;
        record.timestamp = block.timestamp;

        // Update ownership mappings
        ownerLands[newOwner].push(landId);
        _removeLandFromOwner(previousOwner, landId);

        // Log transfer
        transferHistory[landId].push(TransferRecord({
            landId: landId,
            from: previousOwner,
            to: newOwner,
            timestamp: block.timestamp,
            txNote: txNote
        }));

        emit LandTransferred(landId, previousOwner, newOwner);
    }

    /**
     * @dev Lease land to another address
     */
    function leaseLand(string memory landId, address lessee) public landExists(landId) {
        LandRecord storage record = landRecords[landId];
        require(record.verified, "Land not verified");
        require(!record.isLeased, "Already leased");

        record.isLeased = true;
        record.leasedTo = lessee;

        emit LandLeased(landId, lessee);
    }

    /**
     * @dev Revoke lease
     */
    function revokeLease(string memory landId) public landExists(landId) {
        LandRecord storage record = landRecords[landId];
        require(record.isLeased, "Not leased");

        record.isLeased = false;
        record.leasedTo = address(0);

        emit LeaseRevoked(landId);
    }

    /**
     * @dev Update IPFS hash after document re-upload
     */
    function updateIPFSHash(string memory landId, string memory newHash, string memory newMerkleRoot)
        public onlyOwner landExists(landId)
    {
        landRecords[landId].ipfsHash = newHash;
        landRecords[landId].merkleRoot = newMerkleRoot;
    }

    // --- View functions ---

    function getLandRecord(string memory landId) public view returns (LandRecord memory) {
        return landRecords[landId];
    }

    function getOwnerLands(address _owner) public view returns (string[] memory) {
        return ownerLands[_owner];
    }

    function getTransferHistory(string memory landId) public view returns (TransferRecord[] memory) {
        return transferHistory[landId];
    }

    function getAllLandIds() public view returns (string[] memory) {
        return allLandIds;
    }

    function getTotalLands() public view returns (uint256) {
        return allLandIds.length;
    }

    // --- Internal helpers ---

    function _removeLandFromOwner(address _owner, string memory landId) internal {
        string[] storage lands = ownerLands[_owner];
        for (uint i = 0; i < lands.length; i++) {
            if (keccak256(bytes(lands[i])) == keccak256(bytes(landId))) {
                lands[i] = lands[lands.length - 1];
                lands.pop();
                break;
            }
        }
    }

    function toAsciiString(address x) internal pure returns (string memory) {
        bytes memory s = new bytes(40);
        for (uint i = 0; i < 20; i++) {
            bytes1 b = bytes1(uint8(uint(uint160(x)) / (2 ** (8 * (19 - i)))));
            bytes1 hi = bytes1(uint8(b) / 16);
            bytes1 lo = bytes1(uint8(b) - 16 * uint8(hi));
            s[2 * i] = char(hi);
            s[2 * i + 1] = char(lo);
        }
        return string(s);
    }

    function char(bytes1 b) internal pure returns (bytes1 c) {
        if (uint8(b) < 10) return bytes1(uint8(b) + 0x30);
        else return bytes1(uint8(b) + 0x57);
    }
}
