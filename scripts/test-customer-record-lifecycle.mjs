import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../customer-account.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('const terminal='),source.indexOf('function api('));
const presentation=source.slice(source.indexOf('function progress('),source.indexOf('const pendingEstimateDecisions'));
const estimate=source.slice(source.indexOf('function estimateMarkup('),source.indexOf('function decisionStatus('));
const card=source.slice(source.indexOf('function repairCard('),source.indexOf('function renderMetrics('));
const context={esc:value=>String(value??'').replaceAll('<','&lt;'),money:value=>'$'+((Number(value)||0)/100).toFixed(2),date:value=>String(value),Date,Number,String,Boolean,Math,Set};
vm.createContext(context);vm.runInContext(helpers+presentation+estimate+card+'\nthis.records={isClosedRepair,isReadyRepair,statusInfo,humanLabel,paymentMethodLabel,shippingMarkup,repairCard};',context);
const api=context.records;let checks=0;
const check=(actual,expected,message)=>{assert.equal(actual,expected,message);checks++;};
for(const status of ['repaired','ready_for_pickup','customer_declined','unrepairable']){
  const repair={status,pickupAt:null};
  check(api.isClosedRepair(repair),false,status+' stays active while the device is at the shop');
  check(api.isReadyRepair(repair),true,status+' is counted as needing pickup');
  repair.pickupAt='2026-11-28T17:00:00Z';
  check(api.isClosedRepair(repair),true,'Recorded pickup moves the device into history');
  check(api.isReadyRepair(repair),false,'Collected devices are not counted as ready');
}
for(const status of ['sale_complete','completed','cancelled','abandoned'])check(api.isClosedRepair({status}),true);
check(api.isReadyRepair({status:'repair_in_progress'}),false);
check(api.statusInfo({status:'customer_declined'})[2],'Arrange Device Pickup');
check(api.statusInfo({status:'unrepairable'})[2],'Arrange Device Pickup');
check(api.humanLabel('partially_paid'),'Partially Paid');
check(api.paymentMethodLabel('external_pos_card'),'Card');
check(api.paymentMethodLabel('split_tender'),'Split Payment');
check(api.paymentMethodLabel('no_charge'),'No Charge');
check(api.shippingMarkup({intakeMethod:'mail_in',shippingStatus:'outbound_in_transit'}).includes('Return Package in Transit'),true);
const repair={id:'synthetic-only',ticket:'GC-TEST',status:'repair_in_progress',device:{manufacturer:'Apple',model:'iPhone 14'},actions:{},totalCents:0,estimateCents:0,balanceDueCents:0,amountPaidCents:0};
check(api.repairCard({...repair,approvedAt:'2026-11-28T17:00:00Z'}).includes('<small>Repair Total</small><strong>$0.00</strong>'),true,'Approved no-charge repairs show the actual zero total');
check(api.repairCard({...repair,estimateRevision:'zero-quote'}).includes('<small>Estimate</small><strong>$0.00</strong>'),true,'A real zero-dollar estimate is not labelled pending');
check(api.repairCard(repair).includes('<small>Estimate</small><strong>Pending</strong>'),true,'An unquoted default zero still shows Pending');
console.log(`PASS ${checks} customer custody, pickup, readable status/payment/shipping and zero-price checks.`);
