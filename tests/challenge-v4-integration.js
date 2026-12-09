// ربط محرك V4 باختبارات التحدي الحالية دون تغيير دورة الاعتماد أو احتساب النسب.
(function(){
 "use strict";
 let active=null,ready=false;
 const $=id=>document.getElementById(id);
 const frame=()=>$("independentTestRunnerFrame");
 function sendInit(){
  const f=frame();if(!f?.contentWindow||!active||!ready)return;
  f.contentWindow.postMessage({source:"SAFWA_V4_PARENT",type:"SAFWA_V4_INIT",payload:{
   mode:"challenge",testId:active.test.id,attemptNumber:active.attemptNumber,
   studentId:active.test.student_id,studentName:active.test.student_name,studentCode:active.test.student_code,
   testType:active.test.test_type==="hifz"?"سرد":"تجويد",scopeLabel:"",draftVersion:Number(active.test.v4_drafts?.[String(active.attemptNumber)]?.version)||1,draftState:active.test.v4_drafts?.[String(active.attemptNumber)]?.state||{}
  }},"*");
 }
 function attemptDetails(attempt){
  const data=attempt&&attempt.result_data;if(!data)return '';
  const questions=Array.isArray(data.questions)?data.questions:[];
  const rows=questions.map(q=>"<li><b>س"+esc(q.order??"")+" </b>"+esc(q.question??"")+" — الدرجة: "+esc(q.score??"—")+" — "+(q.done?"تمت الإجابة":"لم تتم الإجابة")+(q.deductions?" — الخصم: "+esc(JSON.stringify(q.deductions)):"")+"</li>").join('');
  return "<details class='challenge-v4-result-details'><summary>تفاصيل نتيجة V4 · "+esc(data.grade||"")+"</summary><p>النطاق: "+esc(data.scope_label||"غير محدد")+" · الدرجة: "+esc(data.earned_score??"—")+"/"+esc(data.total_score??"—")+" · الأسئلة: "+esc(data.answered_count??0)+"/"+esc(data.question_count??0)+" · المدة: "+esc(data.duration_seconds??"—")+" ثانية</p>"+(rows?"<ol>"+rows+"</ol>":"<p>لا توجد تفاصيل أسئلة محفوظة.</p>")+"</details>";
 }
 function injectLaunchButtons(test,html){
  const attempts=test.attempts||[];
  const first=attempts.find(a=>Number(a.attempt_number)===1);
  const second=attempts.find(a=>Number(a.attempt_number)===2);
  const hasDraft=n=>{const draft=test.v4_drafts?.[String(n)];return !!(draft&&draft.state&&typeof draft.state==="object"&&Object.keys(draft.state).length);};
  const launch=(n,attempt,disabled=false)=>{const resumable=hasDraft(n);const locked=!!attempt&&!resumable;const title=disabled?"المحاولة الأساسية مقفولة بعد فتح الفرصة الإضافية":locked?"تم تسجيل نتيجة هذه المحاولة بالفعل؛ استخدم أدوات التصحيح بدل إعادة تشغيلها.":"";const label=locked?"تم تسجيل النتيجة — المحاولة "+(n===1?"الأولى":"الإضافية"):resumable?"استكمال المسودة — المحاولة "+(n===1?"الأولى":"الإضافية"):"بدء اختبار V4 — المحاولة "+(n===1?"الأولى":"الإضافية");return "<button type='button' class='secondary challenge-v4-launch' data-challenge-v4-test='"+test.id+"' data-challenge-v4-attempt='"+n+"' "+(disabled||locked?"disabled":"")+(title?" title='"+title+"'":"")+">"+label+"</button>";};
  const controls=launch(1,first,!!test.extra_attempt_type)+(test.extra_attempt_type?launch(2,second):"");
  const details=attemptDetails(first)+attemptDetails(second);const withDetails=details?html.replace('</div></details>',details+'</div></details>'):html;
  return withDetails.replace("<button type='button' class='primary test-approve-btn'",controls+"<button type='button' class='primary test-approve-btn'");
 }
 const originalRender=window.renderAdminTestCard;
 if(typeof originalRender==="function"){
  window.renderAdminTestCard=function(test){return injectLaunchButtons(test,originalRender(test));};
 }
 $("hifzTestAdminList")?.addEventListener("click",async event=>{
  const button=event.target.closest("[data-challenge-v4-test]");if(!button)return;
  const test=(testAdminRows).find(row=>String(row.id)===button.dataset.challengeV4Test);
  const attemptNumber=Number(button.dataset.challengeV4Attempt);
  if(!test||![1,2].includes(attemptNumber)){msg("testAdminMessage","تعذر تحديد الاختبار المطلوب. حدّث القائمة وحاول مرة أخرى.",true);return;}
  if(attemptNumber===2&&!test.extra_attempt_type){msg("testAdminMessage","افتح الفرصة الإضافية أولًا من أدوات الاختبار.",true);return;}
  const savedAttempt=(test.attempts||[]).find(a=>Number(a.attempt_number)===attemptNumber);
  const savedDraft=test.v4_drafts?.[String(attemptNumber)];
  if(savedAttempt&&!(savedDraft?.state&&Object.keys(savedDraft.state).length)){
   msg("testAdminMessage","تم تسجيل نتيجة هذه المحاولة بالفعل. استخدم أدوات تصحيح النتيجة بدل إعادة تشغيلها.",true);return;
  }
  try{
   button.disabled=true;
   const competition=await activeMonthly();
   if(!competition||!test.student_id){throw Error("لا يوجد تحدي نشط أو بيانات الطالب غير مكتملة.");}
   active={test,attemptNumber,competitionId:competition.id};ready=false;
   window.__safwaChallengeV4Active=true;
   $("independentTestRunnerTitle").textContent="اختبار التحدي — "+test.student_name+" — "+(test.test_type==="hifz"?"الحفظ":"التجويد");
   $("independentTestRunner").classList.remove("hidden");
   const f=frame();f.onload=()=>{if(ready)sendInit();};
   f.src="tests/engine-v4.host.html?v=20261209-10";
   msg("testAdminMessage","تم فتح محرك الاختبار للطالب. النتيجة هتتسجل على الاختبار المحدد وتفضل بانتظار اعتماد المشرف.");
  }catch(error){active=null;window.__safwaChallengeV4Active=false;msg("testAdminMessage",error.message,true);}
  finally{button.disabled=false;}
 });
 $("closeIndependentTestRunner")?.addEventListener("click",()=>{
  if(!window.__safwaChallengeV4Active)return;
  active=null;ready=false;window.__safwaChallengeV4Active=false;
  $("independentTestRunner").classList.add("hidden");
  const f=frame();if(f)f.src="about:blank";
  if(typeof loadAdminTestLists==="function")loadAdminTestLists();
 });
 window.addEventListener("message",async event=>{
  const f=frame();if(!f||event.source!==f.contentWindow||!window.__safwaChallengeV4Active)return;
  const message=event.data;if(!message||message.source!=="SAFWA_V4_HOST")return;
  if(message.type==="SAFWA_V4_READY"){ready=true;sendInit();return;}
  if(message.type==="SAFWA_V4_DRAFT"){
   try{
    const payload=message.payload||{};
    if(!active||payload.mode!=="challenge"||payload.testId!==active.test.id||Number(payload.attemptNumber)!==active.attemptNumber)throw Error("المسودة لا تطابق الاختبار والمحاولة المحددين.");
    const {data,error}=await db.rpc("admin_save_v4_challenge_test_draft",{
     p_test_id:active.test.id,p_attempt_number:active.attemptNumber,
     p_expected_version:Number(payload.draftVersion)||1,p_draft_state:payload.state||{}
    });
    if(error)throw error;
    const draftVersion=Number(data?.draftVersion);
    if(!Number.isInteger(draftVersion))throw Error("لم يرجع النظام رقم إصدار المسودة.");
    active.test.v4_drafts=active.test.v4_drafts||{};
    active.test.v4_drafts[String(active.attemptNumber)]={version:draftVersion,state:payload.state||{}};
    f.contentWindow.postMessage({source:"SAFWA_V4_PARENT",type:"SAFWA_V4_ADMIN_ACK",requestId:message.requestId,ok:true,payload:{draftVersion}},"*");
   }catch(error){
    f.contentWindow.postMessage({source:"SAFWA_V4_PARENT",type:"SAFWA_V4_ADMIN_ACK",requestId:message.requestId,ok:false,error:error.message},"*");
    msg("testAdminMessage","تعذر حفظ مسودة الاختبار: "+error.message,true);
   }
   return;
  }
  if(message.type!=="SAFWA_V4_COMPLETE")return;
  try{
   const payload=message.payload||{},record=payload.record||{};
   if(!active||payload.mode!=="challenge")throw Error("سياق اختبار التحدي غير مطابق.");
   if(Number(payload.attemptNumber)!==active.attemptNumber||payload.testId!==active.test.id)throw Error("معرّف الاختبار أو المحاولة لا يطابق الاختيار الحالي.");
   const percentage=Number(record.percentage);
   if(!Number.isFinite(percentage)||percentage<0||percentage>100)throw Error("نسبة نتيجة V4 غير صحيحة.");
   const {data,error}=await db.rpc("admin_complete_v4_challenge_test",{
    p_test_id:active.test.id,p_attempt_number:active.attemptNumber,p_percentage:percentage,p_result_data:record
   });
   if(error)throw error;
   f.contentWindow.postMessage({source:"SAFWA_V4_PARENT",type:"SAFWA_V4_ADMIN_ACK",requestId:message.requestId,ok:true,payload:data||{}},"*");
   msg("testAdminMessage","تم حفظ نتيجة V4 على المحاولة المحددة. النتيجة غير معتمدة حتى يراجعها المشرف.");
   if(active)active.completed=true;
   await loadAdminTestLists();
  }catch(error){
   f.contentWindow.postMessage({source:"SAFWA_V4_PARENT",type:"SAFWA_V4_ADMIN_ACK",requestId:message.requestId,ok:false,error:error.message},"*");
   msg("testAdminMessage","تعذر حفظ نتيجة الاختبار: "+error.message,true);
  }
 });
})();
