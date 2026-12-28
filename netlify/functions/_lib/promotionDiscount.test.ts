import { describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { promotionDiscount, InvalidPromotionCode } from "./promotionDiscount";
const id="promo_1UrU3eCNWxRiI3jgGF3eqKIQ";
function fake(rows:unknown[]){const list=vi.fn().mockResolvedValue({data:rows});return {stripe:{promotionCodes:{list}} as unknown as Stripe,list};}
describe("server validated promotion code",()=>{
  it("preserves ordinary checkout without querying Stripe",async()=>{const {stripe,list}=fake([]);expect(await promotionDiscount(stripe," ")).toEqual({});expect(list).not.toHaveBeenCalled();});
  it("passes only a matching, active authorized code to Stripe",async()=>{const {stripe,list}=fake([{id,code:"FAKE",active:true}]);expect(await promotionDiscount(stripe," fake ")).toEqual({discounts:[{promotion_code:id}]});expect(list).toHaveBeenCalledWith({code:"fake",active:true,limit:10});});
  it("rejects obsolete, inactive, malformed, and unknown codes",async()=>{for(const rows of [[{id:"promo_old",code:"FAKE",active:true}],[{id,code:"FAKE",active:false}],[]]){const {stripe}=fake(rows);await expect(promotionDiscount(stripe,"FAKE")).rejects.toBeInstanceOf(InvalidPromotionCode);}const {stripe}=fake([]);await expect(promotionDiscount(stripe,"bad code!")).rejects.toBeInstanceOf(InvalidPromotionCode);});
});