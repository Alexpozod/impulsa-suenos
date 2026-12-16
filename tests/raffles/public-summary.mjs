import {test} from 'node:test'
import assert from 'node:assert/strict'
import {publicSummary,legalDocument} from '../../lib/raffles/publicSummary.ts'

test('the home and grid use complete copy, preserving amounts and approved summaries',()=>{
  assert.equal(publicSummary(null,'Hasta $5.000.000 CLP. Consulta las bases.'),'Hasta $5.000.000 CLP.')
  assert.equal(publicSummary('Resumen aprobado','Cuerpo.'),'Resumen aprobado')
  assert.equal(publicSummary(null,'Texto sin fin '.repeat(30)),'')
  assert.equal(publicSummary(null,null),'')
})
test('legal documents open over HTTPS or fall back to general rules',()=>{
  assert.equal(legalDocument('https://example.org/bases.pdf'),'https://example.org/bases.pdf')
  for (const href of [null, '', '#', 'http://example.org', 'data:text/plain,example']) assert.equal(legalDocument(href),null)
})
