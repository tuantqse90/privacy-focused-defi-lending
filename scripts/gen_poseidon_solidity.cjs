// CommonJS script to use circomlibjs gencontract
const genContract = require('./node_modules/circomlibjs/src/poseidon_gencontract.js');

// Generate for 2 inputs (state width t=3)
const code = genContract.createCode(2);
console.log(code);
