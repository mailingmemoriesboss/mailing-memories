import { describe,expect,it } from "vitest";
import { singles,master,accessFor,quote } from "../../shared/ebooks";
describe("ebook pricing and access",()=>{
  it("credits distinct ebooks and caps the total",()=>{
    [2499,1999,1499,999,499,0].forEach((price,n)=>expect(quote(master,singles.slice(0,n))).toBe(price));
    expect(quote(master,[singles[0],singles[0]])).toBe(1999);
    expect(quote(master,["unrelated"])).toBe(2499);
    expect(accessFor(singles)).toContain(master);
    expect(accessFor([master])).toContain(singles[3]);
    expect(accessFor(singles.slice(1))).not.toContain(master);
    expect(()=>quote("unknown",[])).toThrow();
  });
});
