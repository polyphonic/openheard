import { describe, expect, test } from "vitest";
import { deliverProductMail } from "@openheard/env/product-mail";

const message = {to:"person@example.com",subject:"Sign in",html:"<p>Continue</p>",text:"Continue"};
const config = { BETTER_AUTH_URL:"https://support.chainpasswords.com", SUPPORT_STAGE:"production", SUPPORT_MAIL_ENABLED:"true" };

describe("product mail",()=>{
  test("preview, missing bindings and unexpected hosts cannot deliver",async()=>{
    let sent=0;
    const send=async()=>{ sent++; return new Response(null,{status:204}); };
    for(const env of [{},{...config,SUPPORT_STAGE:"preview"},{...config,BETTER_AUTH_URL:"https://wrong.example"},{...config,SUPPORT_MAIL_ENABLED:"false"}]){
      expect((await deliverProductMail({...env,SUPPORT_SES:{fetch:send}},message)).ok).toBe(false);
    }
    expect((await deliverProductMail(config,message)).ok).toBe(false);
    expect(sent).toBe(0);
  });
  test("forwards one message to the private relay, retains opt-out headers and never retries ambiguity",async()=>{
    const requests: Request[]=[];
    const env={...config,SUPPORT_SES:{fetch:async(r:Request)=>{requests.push(r);return new Response(null,{status:204});}}};
    const headers={"List-Unsubscribe":"<https://support.chainpasswords.com/api/unsubscribe?t=sample>","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"};
    expect(await deliverProductMail(env,{...message,headers})).toEqual({ok:true});
    expect(requests).toHaveLength(1);
    expect(await requests[0]!.json()).toEqual({...message,headers});
    for(const data of [{...message,to:"a@example.com,b@example.com"},{...message,headers:{Cc:"other@example.com"}},{...message,subject:"x\r\nBcc: other@example.com"}]){
      expect((await deliverProductMail(env,data)).ok).toBe(false);
    }
    expect(requests).toHaveLength(1);
    let attempts=0;
    expect((await deliverProductMail({...config,SUPPORT_SES:{fetch:async()=>{attempts++;throw Error("unknown");}}},message)).ok).toBe(false);
    expect(attempts).toBe(1);
  });
});
