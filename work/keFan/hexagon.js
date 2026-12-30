/* AI六边形 7.51.73 / WNT / MIT. 本地合并修订，来源与许可见 LICENSE.txt。
 * 原题型表、提示词、解析和各站适配器由同一个答题队列使用。 */
(() => {
  if(globalThis.KFHexagon)return;
  function getQuestionType(str) {
      if (!str) return undefined;
      str = String(str).normalize("NFKC").toLowerCase().replace(/\s+/g, "");
      const normalize = k => k.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
      // 题号旁标签在最前面，不能被后面题干里提到的更长题型名称盖过。
      const candidates = Object.keys(TYPE).map(key => ({ key, at: str.indexOf(normalize(key)), length: normalize(key).length }))
          .filter(item => item.at >= 0).sort((a, b) => a.at - b.at || b.length - a.length);
      if (candidates.length) return TYPE[candidates[0].key];
      return undefined;
  }
  const TYPE = {
      "阅读理解（选择）/完型填空": 66,
      "听力训练": 66,
      multichoice: 1,
      multiplechoice: 1,
      singlechoice: 0,
      bijudgement: 3,
      judgement: 3,
      judgment: 3,
      truefalse: 3,
      fillblank: 2,
      fillintheblank: 2,
      shortanswer: 4,
      essay: 4,
      "單選": 0,
      "多選": 1,
      "判斷": 3,
      "簡答": 4,
      "不定项选择": 1,
      "不定項選擇": 1,
      "不定项": 1,
      "不定項": 1,
      "单项选择题": 0,
      "单项选择": 0,
      "单选题": 0,
      "单选": 0,
      "多选": 1,
      "多选题": 1,
      "多项选择题": 1,
      "多项选择": 1,
      "填空题": 2,
      "填空": 2,
      "对错题": 3,
      "判断题": 3,
      "判断正误": 3,
      "判断": 3,
      "主观题": 4,
      "问答题": 4,
      "简答题": 4,
      "名词解释": 5,
      "论述题": 6,
      "计算题": 7,
      "其它": 8,
      "分录题": 9,
      "资料题": 10,
      "连线题": 11,
      "排序题": 13,
      "完形填空": 14,
      "完型填空": 14,
      "阅读理解": 15,
      "口语题": 18,
      "听力题": 19,
      "A1A2题": 0,
      "文件作答": 8
  };
  function questionKind(data) {
      if (data.type === 1) return data.choiceMin === 1 ? "多选题（不定项选择）" : "多选题";
      return ({ 0: "单选题", 2: "填空题", 3: "判断题", 4: "简答题", 5: "名词解释", 6: "论述题", 7: "计算题", 9: "分录题", 10: "资料题" })[data.type] || "未支持题型";
  }
  function questionPrompt(data) {
      const options = data.options || [], kind = questionKind(data);
      const range = options.map((_, i) => String.fromCharCode(65 + i)).join("、");
      let rule;
      if (data.type === 0) rule = "只输出一个正确选项的大写字母，范围：" + range + "。";
      else if (data.type === 1) rule = "输出所有正确选项的大写字母，至少 " + (data.choiceMin === 1 ? 1 : 2) + " 个，范围：" + range + "；不加分隔符或解释。";
      else if (data.type === 3) rule = "只输出“对”或“错”。";
      else if (data.type === 2) rule = "共有 " + (data.blankCount || data.$options && data.$options.length || 1) + " 个空，按顺序作答，多个空用 ### 分隔，不加解释。";
      else rule = "直接完整作答，保留必要的计算、论证和段落；不要用填空分隔符，不限制字数。";
      const opts = [0, 1, 3].includes(data.type) && options.length
          ? "\n选项：\n" + options.map((o, i) => String.fromCharCode(65 + i) + ". " + o).join("\n") : "";
      return "题型：" + kind + (data.typeLabel ? "（页面标注：" + data.typeLabel + "）" : "")
          + "\n题目：" + data.question + opts + "\n要求：" + rule
          + "\n如题干、公式或条件缺失，或无法按该题型确定答案，请回答“无法确定”并说明原因。不要自行假设题意或为凑选项数量补选。";
  }
  function finalAnswerText(answer) {
      let text = String(answer == null ? "" : answer).replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "").trim();
      if (/<think\b/i.test(text)) return "";
      // Only an explicit conclusion or a standalone response is an answer. Never collect letters from reasoning.
      const markers = Array.from(text.matchAll(/(?:最终答案|最后答案|最终结论|最后结论|final\s+answer)\s*(?:\*\*)?\s*(?:[：:]|为|是)?\s*/gi));
      if (markers.length) { const m = markers[markers.length - 1]; text = text.slice(m.index + m[0].length); }
      else {
          const ordinary = Array.from(text.matchAll(/(?:^|\n|[。；;])\s*(?:\*\*)?(?:正确答案|答案|回答|解答|故选|应选|选择|应填|填入)\s*(?:\*\*)?\s*(?:[：:]|为|是)?\s*/g));
          if (ordinary.length) { const m = ordinary[ordinary.length - 1]; text = text.slice(m.index + m[0].length); }
      }
      text = text.replace(/^\s*(?:\*\*|：|:)\s*/, "").trim();
      const fence = text.match(/^\x60\x60\x60(?:text|plaintext|json)?\s*\n?([\s\S]*?)\x60\x60\x60/i);
      if (fence) text = fence[1].trim();
      else text = text.replace(/^\*\*([\s\S]*?)\*\*$/, "$1").replace(/^\x60([^\x60]+)\x60$/, "$1").trim();
      if (/^[{\[]/.test(text)) {
          try { const parsed = JSON.parse(text); const value = parsed.answer ?? parsed.answers ?? parsed;
              if (typeof value === "string") text = value;
              else if (Array.isArray(value) && value.every(v => typeof v === "string")) text = value.join("、");
          } catch (e) {}
      }
      return text.trim();
  }
  function answerTruth(value) {
      const text = String(value || "").normalize("NFKC").trim().replace(/^[A-Z][.、:]\s*/i, "").replace(/[。.!！]$/, "").toLowerCase();
      if (/^(?:对|正确|是|是的|√|✓|true|t|yes|right|correct)$/.test(text)) return true;
      if (/^(?:错|错误|否|不对|不正确|×|✗|false|f|no|wrong|incorrect)$/.test(text)) return false;
      return undefined;
  }
  function choiceIndexesError(indexes, data) {
      const count = data.$options ? data.$options.length : (data.options || []).length;
      if (![0, 1, 3].includes(data.type)) return "此题型不支持按选项填写";
      if (data.typeConflict) return data.typeConflict;
      if (!indexes.length || indexes.some(i => !Number.isInteger(i) || i < 0 || i >= count)) return "答案包含不存在的选项或未识别到选项";
      if (data.type !== 1 && indexes.length !== 1) return questionKind(data) + "只能选择 1 个选项，返回了 " + indexes.length + " 个";
      if (data.type === 1 && indexes.length < (data.choiceMin === 1 ? 1 : 2)) return "多选题只返回了 1 个选项，请复核题目与 AI 答案";
      return "";
  }
  function parseAiAnswer(answer, data) {
      const text = finalAnswerText(answer), bad = error => ({ valid: false, value: "", error });
      if (!text || /^(?:无法确定|无法判断|无法作答|题目信息不足)/.test(text)) return bad("AI 未给出可确认的答案，请检查题干、公式及选项是否完整");
      if (data.typeConflict) return bad(data.typeConflict);
      if ([0, 1, 3].includes(data.type)) {
          let indexes;
          const truth = data.type === 3 ? answerTruth(text) : undefined;
          if (truth !== undefined) {
              indexes = (data.options || []).map((o, i) => answerTruth(o) === truth ? i : -1).filter(i => i >= 0);
              if (indexes.length !== 1) return bad("判断题选项顺序未识别，无法将对错对应到选项");
          } else {
              let candidate = text.normalize("NFKC").replace(/\*\*/g, "").trim();
              // 口语开头：剥掉"选项/选择/应选/故选/应该选/应该是/正确答案/答案/我选/选/填/答/是"这类
              // 结论引导词（白名单、仅限开头）——"选A""应该是A""答案是A"都能认到 A。
              // 刻意不收"分析/讨论/因为"，也绝不"扫到第一个字母就取"，免得从推理里捞字母（守卫钉死）。
              candidate = candidate.replace(/^(?:正确答案|答案|选项|故选|应选|应该选|我选|选择|应该是|应填|选|填|答|是)\s*(?:是|为|选|填)?\s*[:：]?\s*/, "").trim();
              // 结论后面可以跟解释（逗号/顿号/句号/括号/中文都算分界），但字母本身必须在最前、无歧义。
              const m = candidate.match(/^([A-J](?:[\s、,，;；/]*[A-J])*)[.。]?$/i);
              if (!m) return bad("未识别到明确的最终选项答案，请复核 AI 回复");
              const letters = m[1].toUpperCase().match(/[A-J]/g);
          if (new Set(letters).size !== letters.length) return bad("选项字母重复");
          if (/^[A-J]+$/i.test(m[1]) && letters.join("") !== [...letters].sort().join("")) return bad("请核对多选题字母顺序");
          indexes = letters.map(c => c.charCodeAt(0) - 65).sort((a, b) => a - b);
          }
          const error = choiceIndexesError(indexes, data);
          return error ? bad(error) : { valid: true, value: indexes.map(i => String.fromCharCode(65 + i)).join(""), indexes };
      }
      if (![2, 4, 5, 6, 7, 9, 10].includes(data.type)) return bad("此题型尚未支持自动填写，请手动作答");
      return { valid: true, value: text };
  }

  const workers = {
      mooc: [
          {"name": "中国大学MOOC 测验/作业", "root": ".u-questionItem", "question": ".j-title .j-richTxt", "options": ".choices li, .inputArea"},
          {"name": "中国大学MOOC 考试", "root": "[class*=questionBody]", "question": "[class*=questionInfo] .j-richTxt, [class*=questionInfo]", "options": "[class*=optionBody]"}
      ],
      cx: [
          {"name": "超星新版考试", "root": ".questionLi", "question": ".mark_name,h3 div", "options": ".answerBg .answer_p, .textDIV, .eidtDiv"},
          {"name": "学习通作业", "root": ".questionLi", "question": ".mark_name,h3", "options": ".stem_answer .answerBg .answer_p, .textDIV, .eidtDiv", "type": "input[type^=hidden]:first-of-type"},
          {"name": "超星旧版考试", "root": ".TiMu", "question": ".Cy_TItle .clearfix", "options": ".Cy_ulTop .clearfix", "type": "[name^=type]:not([id])"},
          {"name": "超星章节测验", "root": ".clearfix .TiMu", "question": ".Zy_TItle .clearfix", "options": "ul:first-of-type li .after", "type": "input[name^=answertype]"},
          {"name": "超星随堂测验", "root": ".question-item", "question": ".topic-txt", "options": ".topic-option-list", "type": "input[class^=que-type]"}
      ],
      zhs: [
          {"name": "智慧树作业/考试", "root": ".examPaper_subject", "question": ".subject_describe div,.smallStem_describe p", "options": ".subject_node .nodeLab .node_detail", "type": ".subject_type span:first-child"},
          {"name": "智慧树学分课作业", "root": ".questionBox", "question": ".questionContent", "options": ".optionUl label .el-radio__label,.el-checkbox__label", "type": ".questionTit"},
          {"name": "智慧树学分课考试", "root": ".ques-detail", "question": ".questionName .centent-pre", "options": ".radio-view li  .preStyle,.checkbox-views label .preStyle", "type": ".letterSortNum"},
          {"name": "智慧树新形态作业", "root": ".questionContent", "question": ".questionName .centent-pre", "options": ".radio-view li.clearfix, .checkbox-views label.el-checkbox, .fillAnswer", "type": ".letterSortNum"},
          {"name": "智慧树AI助教掌握度", "root": ".exam-item", "question": ".quest-title .option-name", "options": ".exam-item label", "type": ".quest-type"},
          {"name": "智慧树新形态考试", "root": ".question-area-content", "question": "div.flex-1, .question-title, [class*=questionTitle]", "options": "label.user-select.group"}
      ],
      icve: [
          {"name": "职教云考试", "root": ".q_content", "question": ".divQuestionTitle", "options": ".questionOptions .q_option"},
          {"name": "职教云测验", "root": ".panel_item .panel_item", "question": ".preview_cm .preview_stem", "options": ".preview_cm ul li span:last-child"},
          {"name": "职教云MOOC", "root": ".e-q-r", "question": ".e-q-q .ErichText", "options": ".e-a-g li", "type": ".quiz-type"},
          {"name": "资源库 新版", "root": ".subjectDet", "question": "h5,.titleTest span:last-child", "options": ".optionList label", "type": ".title,.titleTest .xvhao"},
          {"name": "资源库 WWW开头", "root": ".questions", "question": ".preview_stem", "options": "li .preview_cont", "type": "input[type=hidden]"},
          {"name": "智慧职教 作业/考试", "root": ".subjectDet", "question": "h5,.titleT .htmlP", "options": ".optionList .el-radio__label,.el-checkbox__label", "type": ".titleTwo,.xvhao"}
      ],
      ykt: [
          {"name": "雨课堂作业", "root": ".container-problem .subject-item", "question": ".problem-body", "options": "label .radioText,.checkboxText"}
      ]
  };

  // The prompt and judge operate on the same visible order as the fill adapter.
  function descriptor(q){
    const [question,...lines]=String(q.body||'').split('\n');
    const options=lines.length===q.count?lines.map(v=>v.replace(/^[A-J]\.\s*/,'').trim()):Array(q.count||0).fill('');
    const judgment=options.length===2&&options.every(v=>answerTruth(v)!==undefined)&&answerTruth(options[0])!==answerTruth(options[1]);
    return {question,options,type:judgment?3:q.multi?1:0,choiceMin:q.strictMulti?2:1};
  }
  function prompt(q){
    const data=descriptor(q),rule=questionPrompt({...data,question:'',options:data.options.map(()=> '')});
    // 题干和选项单独作为用户消息发送，避免重复计费。
    return rule.slice(0,rule.indexOf('题目：'))+rule.slice(rule.lastIndexOf('\n要求：')+1);
  }
  function choose(line,q){
    const data=descriptor(q);
    const normalize=v=>v.normalize('NFKC').trim().replace(/\s+/g,' ');
    const s=normalize(line).replace(/\*\*/g,'').replace(/^(?:答案|正确答案|最终答案|应该选|应选|故选|我选|选项|选择|选)(?:是|为)?\s*[:：]?\s*/,'').trim();
    const opts=data.options.map(normalize);
    const match=opts.indexOf(s);
    const marked=s.match(/^([A-J])[.、:)]\s*(.+)$/i);
    if(marked&&!(q.multi&&/^[A-J](?:、\s*[A-J])+$/i.test(s))){
      const letter=marked[1].toUpperCase();
      if(opts[letter.charCodeAt(0)-65]!==normalize(marked[2]))return null;
      return parseAiAnswer(letter,data);
    }
    if(match>=0&&s&&opts.lastIndexOf(s)===match){
      // An option named AB is one piece of text, never two inferred clicks.
      if(q.multi&&/^[A-J]{2,}$/i.test(s))return null;
      if(/^[A-J]$/i.test(s)&&s.toUpperCase().charCodeAt(0)-65!==match)return null;
      return parseAiAnswer(String.fromCharCode(65+match),data);
    }
    if(!/^[A-J](?:[\s、,，;；/]*[A-J])*[。.]?$/i.test(s)&&!(data.type===3&&answerTruth(s)!==undefined))return null;
    return parseAiAnswer(s,data);
  }
  function forSite(platform){
    const rules=workers[platform]||[];
    const selectors=field=>[...new Set(rules.map(r=>r[field]).filter(Boolean))].join(',');
    function match(root){
      for(const w of rules){
        if(!root.matches(w.root))continue;
        const title=root.querySelector(w.question)||(w.root==='.examPaper_subject'&&
          root.querySelector('.subject_describe,.smallStem_describe'));
        if(!title)continue;
        const label=w.type&&root.querySelector(w.type);
        const kind=label&&label.tagName!=='INPUT'?label.textContent.trim():'';
        const type=getQuestionType(kind);
        return {name:w.name,title,type,strictMulti:type===1&&!/不定[项項]/.test(kind),options:w.options};
      }
      return null;
    }
    return {roots:selectors('root'),match};
  }
  globalThis.KFHexagon={forSite,prompt,choose,questionKind,getQuestionType};
})();
