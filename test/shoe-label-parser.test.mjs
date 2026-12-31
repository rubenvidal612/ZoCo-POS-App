import assert from 'node:assert/strict';
import {parseShoeLabel as parse,groupScans,reconcilePrintedReadings} from '../app/js/shoe-label-parser.js';
const samples=[['ESTILO: 24\nMIGA\nBASE: CUÑA\n25.5','24','MIGA','25.5'],['ESTILO: 24\nMIGA\nBASE: CUÑA\n22.0','24','MIGA','22'],['ESTILO: 24\nROJO\nBASE: CUÑA\n(24.5)','24','ROJO','24.5'],['24 CHANCLA ROJO 4','24','ROJO','24'],['585 JEANS 19','585','JEANS','19'],['585 JEANS 18','585','JEANS','18'],['Estilo: 6058\nEst-6058 18/21 Blanco\nOP: 2629226\nUSA EURO MEX\n1Y 32 20\n605801420','6058','BLANCO','20']];
for(const [str,code,color,size] of samples){const p=parse(str);assert.deepEqual([p.code,p.color,p.size],[code,color,size],str);}
assert(!parse('585 JEANS 19\n585 JEANS 18').code);assert(!parse('ESTILO: 24\nROJO\nBASE: CUNA').size);assert.deepEqual(groupScans([{code:'585',color:'JEANS',size:'18'},{code:'585',color:'JEANS',size:'18'}]),[{code:'585',color:'JEANS',size:'18',quantity:2}]);console.log('10 parser/group checks passed');

const partial=parse('ESTILO:\nORO\nBASE: SOL');assert.equal(partial.code,'');assert.equal(partial.color,'ORO');assert.equal(partial.size,'');
assert.equal(parse('ESTILO: ORO\nORO\nBASE: SOL').code,'');assert.deepEqual([parse('ESTILO: 8\nORO\nBASE: SOL\n26.0)').code,parse('ESTILO: 8\nORO\nBASE: SOL\n26.0)').size],['8','26']);
assert.equal(parse('ESTILO:\nORO\nESTILO: 6\nORO\n24.5').code,'');console.log('Color/style separation and one-box regression passed');

const yute=parse('ESTIL©O: O7\nYUTE-ORO\nBASE: SOL\n25.0)');assert.deepEqual([yute.code,yute.color,yute.size],['07','YUTE-ORO','25']);
assert.equal(parse('ESTILO: 07\nYUTE ORO\nBASE: SOL\n25').color,'YUTE ORO');
const incorrect=parse('ESTILO: 077\nORO\nBASE: SOL\n25.0');const left=parse('ESTILO: 07\nYUTE-ORO\nBASE: SOL');
assert.equal(reconcilePrintedReadings(incorrect,left).code,'');assert.equal(reconcilePrintedReadings(incorrect,left).color,'');
const corrected=reconcilePrintedReadings(incorrect,left,left);assert.deepEqual([corrected.code,corrected.color,corrected.size],['07','YUTE-ORO','25']);
console.log('YUTE-ORO, leading zero, and conflicting OCR consensus checks passed');

const stamp=parse('08 Liso ORO\nCHANCLA 4 ½');assert.deepEqual([stamp.code,stamp.color,stamp.size],['08','ORO','24.5']);assert.deepEqual(stamp.warnings,[]);
assert.equal(parse('08 LISO ORO\nCHANCLA\n4%').size,'');
assert.equal(parse('08 LISO ORO 4 1/2\nCHANCLA\n06 LISO ORO 4 1/2').code,'');
const rawPhone=parse('8 Liso\nOra\nwLb\n4');assert.equal(rawPhone.code,'');assert.equal(rawPhone.size,'');
console.log('Stamped half sizes, ambiguity, and actual difficult phone OCR verified');
