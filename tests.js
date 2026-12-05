// واجهة إدارة اختبارات الحفظ والتجويد، منفصلة عن نقاط التحدي.
let selectedTestStudentId=null;
let selectedTestStudent=null;
let testAdminRows=[];

function renderTestStudentSearch(){
 const host=$("testStudentSearchResults"),q=normalizeStudentName($("testStudentSearch").value.trim());
 if(!host)return;
 if(selectedTestStudent){
  host.innerHTML="";
  $("testSelectedStudent").innerHTML="<b>"+esc(selectedTestStudent.full_name)+"</b><span>الكود: "+esc(selectedTestStudent.student_code)+"</span><button type='button' class='history-btn' id='testChangeStudent'>تغيير الطالب</button>";
  $("testSelectedStudent").classList.remove("hidden");$("testAssignBtn").disabled=false;return;
 }
 $("testSelectedStudent").classList.add("hidden");$("testSelectedStudent").innerHTML="";$("testAssignBtn").disabled=true;
 if(!q){host.innerHTML="<p class='muted-note'>ابدأ بكتابة اسم الطالب أو كوده.</p>";return}
 const code=$("testStudentSearch").value.trim();
 const rows=dashboardStudents.filter(s=>matchesStudentName(s.full_name,q)||String(s.student_code||"").includes(code)).slice(0,12);
 host.innerHTML=rows.length?rows.map(s=>"<button type='button' class='test-student-result' data-test-select='"+s.id+"'><b>"+esc(s.full_name)+"</b><small>الكود: "+esc(s.student_code)+" · المجموعة: "+esc(s.group_level||"غير محددة")+"</small></button>").join(""):"<p class='muted-note'>لم يتم العثور على طالب مطابق.</p>";
}
$("testStudentSearch")?.addEventListener("input",()=>{selectedTestStudent=null;selectedTestStudentId=null;renderTestStudentSearch()});
$("testStudentSearchResults")?.addEventListener("click",e=>{
 const b=e.target.closest("[data-test-select]");if(!b)return;
 selectedTestStudent=dashboardStudents.find(s=>s.id===b.dataset.testSelect)||null;
 selectedTestStudentId=selectedTestStudent?.id||null;renderTestStudentSearch();
});
$("testSelectedStudent")?.addEventListener("click",e=>{
 if(e.target.id!=="testChangeStudent")return;
 selectedTestStudent=null;selectedTestStudentId=null;renderTestStudentSearch();
});
$("testAssignBtn")?.addEventListener("click",async()=>{
 try{
  if(!selectedTestStudentId)throw Error("اختَر الطالب الأول.");
  const competition=await activeMonthly();if(!competition)throw Error("ابدأ تحدي الصفوة قبل إسناد الاختبارات.");
  const hifz=Number($("testHifzCount").value),tajweed=$("testAssignTajweed").checked;
  if(hifz===0&&!tajweed)throw Error("اختَر اختبار حفظ أو اختبار تجويد على الأقل.");
  $("testAssignBtn").disabled=true;
  const {error}=await db.rpc("admin_assign_student_tests",{p_competition_id:competition.id,p_student_id:selectedTestStudentId,p_hifz_count:hifz,p_tajweed:tajweed});
  if(error)throw error;
  const user=await currentAdmin();await writeAudit(user,"assign","student_test",selectedTestStudentId,{competition_id:competition.id,hifz_count:hifz,tajweed});
  msg("testAdminMessage","تم إسناد الاختبارات للطالب بنجاح.");
  $("testStudentSearch").value="";selectedTestStudent=null;selectedTestStudentId=null;renderTestStudentSearch();await loadAdminTestLists();
 }catch(error){msg("testAdminMessage","تعذر إسناد الاختبارات: "+error.message,true)}
 finally{$("testAssignBtn").disabled=!selectedTestStudentId}
});
function testTypeName(type){return type==="hifz"?"اختبار الحفظ":"اختبار التجويد"}
function renderAdminTestCard(test){
 const attempts=test.attempts||[],first=attempts.find(a=>Number(a.attempt_number)===1),second=attempts.find(a=>Number(a.attempt_number)===2);
 const extraType=test.extra_attempt_type==="second_chance"?"فرصة ثانية":test.extra_attempt_type==="improvement"?"تحسين مستوى":"";
 const student="<div class='test-admin-student'><b>"+esc(test.student_name)+"</b><small>الكود: "+esc(test.student_code)+"</small></div>";
 const input=(n,a,disabled=false)=>"<div class='test-attempt-row'><label>المحاولة "+(n===1?"الأولى":"الإضافية")+" <input id='test-percent-"+test.id+"-"+n+"' type='number' min='0' max='100' step='0.01' value='"+(a?Number(a.percentage):"")+"' placeholder='النسبة %' "+(disabled?"disabled":"")+"></label><button type='button' class='secondary' data-test-save='"+test.id+"' data-attempt='"+n+"' "+(disabled?"disabled":"")+">"+(a?"حفظ / تصحيح النسبة":"تسجيل النتيجة")+"</button></div>";
 let extra="";
 if(first&&!test.extra_attempt_type)extra="<div class='test-extra-open'><label>نوع الفرصة الإضافية <select id='test-extra-kind-"+test.id+"'><option value='second_chance'>فرصة ثانية</option><option value='improvement'>تحسين مستوى</option></select></label><button type='button' class='history-btn' data-test-open-extra='"+test.id+"'>فتح الفرصة الإضافية</button></div>";
 else if(test.extra_attempt_type)extra="<p class='test-extra-kind'>الفرصة الإضافية: "+esc(extraType)+"</p>"+input(2,second,false);
 const ready=!!first&&(!test.extra_attempt_type||!!second);
 return "<article class='test-admin-card' data-test-type='"+test.test_type+"'>"+student+"<div class='test-admin-title'><b>"+testTypeName(test.test_type)+(test.test_type==="hifz"?" رقم "+test.test_number:"")+"</b><span class='test-approval-state "+(test.approved_at?"is-approved":"")+"'>"+(test.approved_at?"معتمد":"بانتظار الاعتماد")+"</span></div>"+input(1,first,!!test.extra_attempt_type)+extra+"<button type='button' class='primary test-approve-btn' data-test-approve='"+test.id+"' "+(!ready||test.approved_at?"disabled":"")+">اعتماد نتيجة الاختبار</button></article>";
}
async function loadAdminTestLists(){
 const h=$("hifzTestAdminList"),t=$("tajweedTestAdminList");if(!h||!t)return;
 try{
  const competition=await activeMonthly();
  if(!competition){h.innerHTML=t.innerHTML="<p class='muted-note'>ابدأ تحدي الصفوة لإدارة اختبارات النسخة الحالية.</p>";return}
  const {data,error}=await db.rpc("admin_list_student_tests",{p_competition_id:competition.id,p_student_id:null});if(error)throw error;
  testAdminRows=data?.tests||[];
  const hifz=testAdminRows.filter(x=>x.test_type==="hifz"),tajweed=testAdminRows.filter(x=>x.test_type==="tajweed");
  h.innerHTML=hifz.length?hifz.map(renderAdminTestCard).join(""):"<p class='muted-note'>لم يتم إسناد اختبارات حفظ حتى الآن.</p>";
  t.innerHTML=tajweed.length?tajweed.map(renderAdminTestCard).join(""):"<p class='muted-note'>لم يتم إسناد اختبار تجويد حتى الآن.</p>";
 }catch(error){h.innerHTML=t.innerHTML="<p class='muted-note'>تعذر تحميل الاختبارات: "+esc(error.message)+"</p>"}
}
async function handleAdminTestAction(e){
 const b=e.target.closest("[data-test-save],[data-test-open-extra],[data-test-approve]");if(!b)return;
 try{
  b.disabled=true;
  if(b.hasAttribute("data-test-save")){
   const id=b.dataset.testSave,n=Number(b.dataset.attempt),value=Number($("test-percent-"+id+"-"+n).value);
   if(!Number.isFinite(value)||value<0||value>100)throw Error("اكتب نسبة صحيحة من 0 إلى 100.");
   const {error}=await db.rpc("admin_record_test_attempt",{p_test_id:id,p_attempt_number:n,p_percentage:value});if(error)throw error;
   msg("testAdminMessage","تم حفظ النسبة. راجع النتيجة ثم اعتمد الاختبار.");
  }else if(b.hasAttribute("data-test-open-extra")){
   const id=b.dataset.testOpenExtra,kind=$("test-extra-kind-"+id).value;
   if(!confirm("فتح فرصة إضافية واحدة لهذا الاختبار بنوع: "+(kind==="second_chance"?"فرصة ثانية":"تحسين مستوى")+"؟"))return;
   const {error}=await db.rpc("admin_open_extra_test_attempt",{p_test_id:id,p_attempt_type:kind});if(error)throw error;
   msg("testAdminMessage","تم فتح فرصة إضافية واحدة لهذا الاختبار.");
  }else{
   const id=b.dataset.testApprove;
   if(!confirm("اعتماد النتيجة الحالية لهذا الاختبار؟"))return;
   const {error}=await db.rpc("admin_approve_test",{p_test_id:id});if(error)throw error;
   msg("testAdminMessage","تم اعتماد الاختبار.");
  }
  await loadAdminTestLists();
 }catch(error){msg("testAdminMessage","تعذر تنفيذ العملية: "+error.message,true)}
 finally{b.disabled=false}
}
$("hifzTestAdminList")?.addEventListener("click",handleAdminTestAction);
$("tajweedTestAdminList")?.addEventListener("click",handleAdminTestAction);

async function loadStudentTestResults(code){
 const host=$("studentProfile");if(!host)return;
 let panel=host.querySelector(".student-tests-panel");if(panel)panel.remove();
 panel=document.createElement("section");panel.className="student-tests-panel student-progress-card";
 panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>جاري تحميل نتائج الاختبارات...</p>";host.append(panel);
 try{
  const {data,error}=await publicGateway("tests",{p_student_code:code});if(error)throw error;
  const tests=data?.tests||[];
  if(!tests.length){panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>لم يتم إسناد اختبارات لك في تحدي الصفوة الحالي.</p>";return}
  const cards=tests.map(test=>{
   const name=test.test_type==="hifz"?"اختبار الحفظ "+test.test_number:"اختبار التجويد";
   const attempts=(test.attempts||[]).map(a=>"<div class='student-test-attempt'><span>"+(Number(a.attempt_number)===1?"المحاولة الأساسية":"المحاولة الإضافية")+"</span><b>"+Number(a.percentage).toLocaleString("ar-EG")+"%</b></div>").join("");
   return "<article class='student-test-result-card'><div><b>"+name+"</b><small>"+(test.approved?"تم اعتماد النتيجة":"النتيجة قيد الاعتماد")+"</small></div>"+(attempts||"<p class='muted-note'>لم تُسجل نتيجة بعد.</p>")+"</article>";
  }).join("");
  const final=data.hifz_complete&&data.hifz_final_percent!==null?"<div class='student-hifz-final'><span>النسبة النهائية للحفظ</span><strong>"+Number(data.hifz_final_percent).toLocaleString("ar-EG")+"%</strong></div>":"<p class='muted-note'>النسبة النهائية للحفظ هتظهر بعد تسجيل واعتماد كل اختبارات الحفظ المسندة إليك.</p>";
  panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>كل اختبار مستقل، ونتيجة التجويد لا تدخل في نسبة الحفظ.</p><div class='student-test-results'>"+cards+"</div>"+final;
 }catch(error){panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>تعذر تحميل نتائج الاختبارات حاليًا. حاول الاستعلام مرة أخرى.</p>"}
}
