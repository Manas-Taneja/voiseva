import {test} from "node:test";
import assert from "node:assert/strict";
import "./extension/ors-rules.js";
const {today,openCell,weekday,locationPhrase,hospitalSuggestion} = globalThis.orsRules;
const green = "rgb(60, 179, 113)";
function cell(date, title, color=green, disabled=false) {
  return {dataset:{date},isConnected:true,matches:()=>disabled,querySelectorAll:()=>title==null ? [] : [{textContent:title,style:{backgroundColor:color}}]};
}
test("India date changes before UTC midnight",()=>{
  assert.equal(today(new Date("2026-12-12T18:30:00Z")),"2026-12-13");
});
test("live calendar needs positive evidence of an open day",()=>{
  const allowed = el=>openCell(el,true,green,"2026-12-13");
  for (const el of [cell("2026-11-29","A"),cell("2026-12-13",null),cell("2026-12-14","Full"),cell("2026-12-15","A","red"),cell("2026-12-16","A",green,true),{...cell("2026-12-15","A"),isConnected:false}]) assert.equal(allowed(el),false);
  assert.equal(allowed(cell("2026-12-13","A")),true);
  assert.equal(allowed(cell("2026-12-19","Few slots available")),true);
});
test("weekdays are constraints and negations cannot become an accepted date",()=>{
  assert.equal(weekday("i can only go on friday").i,5);
  assert.equal(weekday("शुक्रवार").i,5);
  for(const term of ["not friday","friday or saturday","next friday"]) assert.equal(weekday(term),null);
});
test("locality detection leaves questions and credentials out of map search",()=>{
  assert.equal(locationPhrase("मालविया नगर"),"मालविया नगर");
  assert.equal(locationPhrase("sarvodya enclave"),"sarvodya enclave");
  assert.equal(locationPhrase("hospital ka naam nahi pata main lajpat nagar mein rehta hoon"),"lajpat nagar");
  for(const term of ["why","123456","what about safdarjung","house 1 lake road"]) assert.equal(locationPhrase(term),null);
});
test("a noisy transcript can propose only a unique listed candidate",()=>{
  const hints={general:["सफदरजंग"],other:["सफदरजंग"]};
  assert.equal(hospitalSuggestion("सिरदर्द जंग",["General"],hints),"General");
  assert.equal(hospitalSuggestion("सिरदर्द जंग",["Other","General"],hints),undefined);
  assert.equal(hospitalSuggestion("सिरदर्द जंग",[],hints),undefined);
});
test("calendar questions ask for options, and review cancellation is explicit",()=>{
  const {asksDates,dismissReview}=globalThis.orsRules;
  for(const text of ["कौन से कौन से दिन हैं","कौन कौन सी तारीखें हैं","kaun se din","show me the dates","which monday","is the 14th available"]) assert.ok(asksDates(text));
  for(const text of ["theek hai","whatever is available","14","first available"]) assert.ok(!asksDates(text));
  for(const text of ["cancel","कैंसल","go back"]) assert.ok(dismissReview(text));
  for(const text of ["don't cancel","confirm","yes","cancel my booking"]) assert.ok(!dismissReview(text));
});
test("campus pins require one hospital in the selected state",()=>{
  const {campus}=globalThis.orsRules;
  const hospital={properties:{countrycode:"IN",osm_value:"hospital",state:"Delhi",name:"Test Hospital",street:"Test Road",city:"New Delhi"},geometry:{coordinates:[77,28]}};
  assert.deepEqual(campus([hospital],"Test Hospital","Delhi"),{address:"Test Road, New Delhi",pin:"28,77"});
  assert.equal(campus([hospital,hospital],"Test Hospital","Delhi"),null);
  assert.equal(campus([hospital],"Test Hospital","Bihar"),null);
  assert.equal(campus([hospital],"Other Hospital","Delhi"),null);
});
