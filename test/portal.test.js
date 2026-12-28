import test from "node:test";import assert from "node:assert/strict";import {portalScope,roleAllowed,slugify} from "../src/portal.js";
test("portal route and tenant isolation",()=>{assert.equal(slugify("Royal Kitchen"),"royal-kitchen");const a={slug:"royal-kitchen",role:"OWNER"};assert.equal(roleAllowed(portalScope("/r/royal-kitchen/admin"),a),true);assert.equal(roleAllowed(portalScope("/r/other-kitchen/admin"),a),false);assert.equal(roleAllowed(portalScope("/super-admin"),a),false);assert.equal(roleAllowed(portalScope("/r/royal-kitchen/kitchen"),a),true);assert.equal(roleAllowed(portalScope("/r/royal-kitchen/kitchen"),{slug:"royal-kitchen",role:"KITCHEN"}),true);assert.equal(roleAllowed(portalScope("/super-admin"),{role:"SUPER_ADMIN"}),true);assert.equal(portalScope("/"),null)});
test("POS redirects to the admin billing tab without adding staff privileges",()=>{
  const portal=portalScope("/r/alpha/admin");
  assert.equal(portalScope("/r/alpha/pos"),null);
  assert.equal(portalScope("/r/alpha/team"),null);
  assert.equal(roleAllowed(portal,{slug:"alpha",role:"POS"}),true);
  assert.equal(roleAllowed(portal,{slug:"alpha",role:"WAITER"}),false);
  assert.equal(roleAllowed(portal,{slug:"bravo",role:"POS"}),false);
});
