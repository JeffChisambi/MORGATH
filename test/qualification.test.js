import {test} from 'node:test';import assert from 'node:assert/strict';import {evaluate} from '../src/qualification.js';
test('omission does not prove absence',()=>assert.equal(evaluate({},['no_website'],'AND').status,'Needs review'));
test('present website disproves no website',()=>assert.equal(evaluate({websiteUri:'https://example.com'},['no_website'],'AND').status,'Not qualified'));
test('AND and OR use three-valued logic',()=>{const p={nationalPhoneNumber:'123'};assert.equal(evaluate(p,['has_phone','no_website'],'AND').status,'Needs review');assert.equal(evaluate(p,['has_phone','no_website'],'OR').status,'Qualified')});
test('numeric thresholds',()=>{assert.equal(evaluate({userRatingCount:5},['low_reviews'],'AND').status,'Qualified');assert.equal(evaluate({rating:4},['low_rating'],'AND').status,'Not qualified')});
test('website-discovered emails provide positive evidence only',()=>{const p={enrichment:{emails:[{value:'hello@example.org'}]}};assert.equal(evaluate(p,['has_email'],'AND').status,'Qualified');assert.equal(evaluate(p,['no_email'],'AND').status,'Not qualified');assert.equal(evaluate({enrichment:{emails:[]}},['no_email'],'AND').status,'Needs review')});
