import {affiliatePlan} from './affiliate-program.js';

// Gross allocations only. Actual settlement fees and taxes are reported by Mercado Pago.
export function splitQuote({plan,activeClients=0,referred=true}={}){
 if(!['esencial','inteligente'].includes(plan))throw Error('Plan no válido');
 if(!Number.isSafeInteger(activeClients)||activeClients<0)throw Error('Cartera no válida');
 if(typeof referred!=='boolean')throw Error('Referencia no válida');
 const {price,commission}=affiliatePlan(plan==='inteligente',activeClients>=5);
 const affiliate=referred?commission:0;
 return Object.freeze({plan,activeClients,referred,total:price,affiliate,zoco:price-affiliate});
}
