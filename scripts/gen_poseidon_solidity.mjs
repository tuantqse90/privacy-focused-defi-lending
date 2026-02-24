/**
 * Generate PoseidonT3 Solidity contract using circomlibjs gencontract.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// circomlibjs provides a contract generator
const genContract = require('circomlibjs/src/poseidon_gencontract.js');

// Generate for 2 inputs (state width t=3)
const contract = genContract.createCode(2);  // nInputs = 2
console.log(contract);
