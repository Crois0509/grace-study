// 실무 도구(역산 스케줄러, 1초 계산기), 실전 상황극 시뮬레이션, 튜토리얼 & 달성 보상 데이터
window.VENDOR_TOOLS = (() => {
  "use strict";

  const SCHEDULER_PRESETS = {
    japan: {
      name: "일본 수출 (FCL 기준)",
      steps: [
        { offset: -21, title: "포워더 FCL 스페이스 선확보", detail: "10PLT(20FT) / 20PLT(40FT) 기준 2~3주 전 미리 부킹" },
        { offset: -14, title: "입고 일정 재확인 & 사진 6종 사전 요청", detail: "브랜드사에 정확한 입고일 재확인 + LOT/EXP 착인·패킹 사진 요청" },
        { offset: -10, title: "현지 창고 OK 확인 & FOB 단가 컨펌", detail: "일본 출고용 톡방 스페이스 OK 회신 + 경영기획실 FOB 단가 컨펌" },
        { offset: -5, title: "출고 전 제품·패킹 사진 6종 수령", detail: "SKU별 LOT/EXP 착인·단상자·용기·카톤 내외부·팔레트 사진 검수" },
        { offset: -3, title: "확정 PL 수령 + 쉬핑마크 & 최종 CI/PL", detail: "물류창고/브랜드사 확정 PL 받고 쉬핑마크 첨부 및 숫자 크로스체크" },
        { offset: 0, title: "출고 진행 & 일본 지사 선적통지 발송", detail: "3PL 창고(또는 직납) 출고 + 사진·최종 CI/PL·체크리스트 발송" },
        { offset: 2, title: "수출신고필증 · 재무 업로드 · 유니패스 등록", detail: "재무부 폴더(선적일자_수출처_국가_금액) 업로드 & 주문/선적등록·현황판 체크" }
      ]
    },
    overseas: {
      name: "해외 수출 일반 (FOB/CIF 기준)",
      steps: [
        { offset: -21, title: "재고 확인 & 협력사 생산 발주", detail: "3PL 재고 확인, 부족 시 협력사 발주 및 유통기한(Shelf-life) 조건 체크" },
        { offset: -14, title: "PI 발행 · 입금 확인 & 포워더 부킹", detail: "선결제(T/T) 조건 입금 여부 확인 후 포워더 선복(FCL/LCL) 예약" },
        { offset: -5, title: "출고 지시 & 실제 패킹 데이터 수령", detail: "총 박스 수, 입수량, N.W/G.W, CBM, Lot No. & EXP 취합" },
        { offset: -2, title: "최종 CI/PL · CO 서류 마감 (Doc Cut-off)", detail: "G.W > N.W, 단가×수량, HS Code 크로스체크 후 포워더 전달" },
        { offset: 0, title: "선적 완료 & 바이어 출발 안내 (ETD/ETA)", detail: "B/L 초안 오타 검수 및 바이어에게 최종 서류·일정 공유" }
      ]
    },
    domestic: {
      name: "국내 대형 유통 · 행사 (올영세일 등)",
      steps: [
        { offset: -28, title: "안전재고 확보 & 기획세트 임가공 발주", detail: "본품+증정품 합포장 리드타임 확보 및 기획세트 신규 바코드 등록 체크" },
        { offset: -14, title: "행사 분담금 메일 확정 & POP/배너 전달", detail: "브랜드·벤더·유통사 마진 분담 비율 이메일 확정 및 홍보물 스펙 전달" },
        { offset: -5, title: "물류센터 입고 검수 & 유통기한 체크", detail: "유통사 최소 잔여 유통기한 기준 충족 여부 및 박스 상태 확인" },
        { offset: -2, title: "입고 예약 및 3PL 출고 지시서 전달", detail: "유통사 센터 입고 시간·팔레트 규격 맞춰 출고 지시" },
        { offset: 0, title: "정상 입고 확인 & Sell-out 모니터링", detail: "결품(OOS) 및 매장 진열(VMD/골든존) 상태 체크 시작!" }
      ]
    }
  };

  function formatKoDate(dateObj) {
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    const m = dateObj.getMonth() + 1;
    const d = dateObj.getDate();
    return `${m}/${d}(${days[dateObj.getDay()]})`;
  }

  function computeSchedule(typeKey, targetDateStr) {
    const preset = SCHEDULER_PRESETS[typeKey] || SCHEDULER_PRESETS.japan;
    const [y, m, d] = targetDateStr.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return {
      name: preset.name,
      targetLabel: formatKoDate(target),
      items: preset.steps.map((s) => {
        const dt = new Date(target);
        dt.setDate(dt.getDate() + s.offset);
        const diffFromToday = Math.round((dt.getTime() - today.getTime()) / 86400000);
        const dLabel = s.offset === 0 ? "D-Day" : s.offset < 0 ? `D${s.offset}` : `D+${s.offset}`;
        let status = "upcoming";
        if (diffFromToday < 0) status = "past";
        else if (diffFromToday === 0) status = "today";
        return {
          ...s,
          dLabel,
          dateLabel: formatKoDate(dt),
          status
        };
      })
    };
  }

  // --- 4-in-1 실무 계산기 ---
  function renderCalculator(tab, container) {
    if (tab === "margin") {
      container.innerHTML = `
        <div class="tool-form-box">
          <div class="calc-grid-2">
            <div>
              <label class="tool-label" for="cSrp">소비자가 (원)</label>
              <input type="number" id="cSrp" class="tool-input" value="20000" inputmode="numeric" />
            </div>
            <div>
              <label class="tool-label" for="cSup">공급가 (원)</label>
              <input type="number" id="cSup" class="tool-input" value="11000" inputmode="numeric" />
            </div>
          </div>
        </div>
        <div class="calc-result-card" id="cMarginOut"></div>`;
      const update = () => {
        const srp = Number(container.querySelector("#cSrp").value) || 0;
        const sup = Number(container.querySelector("#cSup").value) || 0;
        const out = container.querySelector("#cMarginOut");
        if (srp <= 0) {
          out.innerHTML = `<p class="calc-res-note" style="border:none;margin:0;padding:0;">소비자가를 입력해 주세요.</p>`;
          return;
        }
        const supplyRate = (sup / srp) * 100;
        const marginRate = 100 - supplyRate;
        const marginWon = srp - sup;
        out.innerHTML = `
          <div class="calc-res-row"><span>공급율 (납품가 비율)</span><strong>${supplyRate.toFixed(1)}%</strong></div>
          <div class="calc-res-row"><span>유통사 마진율</span><strong>${marginRate.toFixed(1)}%</strong></div>
          <div class="calc-res-row"><span>개당 유통사 마진</span><strong>${marginWon.toLocaleString()}원</strong></div>
          <p class="calc-res-note">💡 공식: 공급율 = 공급가 ÷ 소비자가 × 100 (공급율 + 유통사 마진율 = 100%)</p>`;
      };
      container.querySelectorAll("input").forEach((i) => i.addEventListener("input", update));
      update();
      return;
    }

    if (tab === "roas") {
      container.innerHTML = `
        <div class="tool-form-box">
          <div class="calc-grid-2">
            <div>
              <label class="tool-label" for="cAdSpend">광고비 (만 원)</label>
              <input type="number" id="cAdSpend" class="tool-input" value="100" inputmode="decimal" />
            </div>
            <div>
              <label class="tool-label" for="cAdRev">발생 매출 (만 원)</label>
              <input type="number" id="cAdRev" class="tool-input" value="320" inputmode="decimal" />
            </div>
          </div>
          <div>
            <label class="tool-label" for="cProdMargin">제품 순마진율 (%) — 원가·수수료 제외</label>
            <input type="number" id="cProdMargin" class="tool-input" value="40" inputmode="decimal" />
          </div>
        </div>
        <div class="calc-result-card" id="cRoasOut"></div>`;
      const update = () => {
        const spend = Number(container.querySelector("#cAdSpend").value) || 0;
        const rev = Number(container.querySelector("#cAdRev").value) || 0;
        const margin = Number(container.querySelector("#cProdMargin").value) || 0;
        const out = container.querySelector("#cRoasOut");
        if (spend <= 0 || margin <= 0) {
          out.innerHTML = `<p class="calc-res-note" style="border:none;margin:0;padding:0;">광고비와 마진율을 입력해 주세요.</p>`;
          return;
        }
        const roas = (rev / spend) * 100;
        const bepRoas = (100 / margin) * 100;
        const netProfit = rev * (margin / 100) - spend;
        const isProfit = netProfit >= 0;
        out.innerHTML = `
          <div class="calc-res-row"><span>현재 ROAS</span><strong>${roas.toFixed(0)}%</strong></div>
          <div class="calc-res-row"><span>손익분기점 (BEP) ROAS</span><strong>${bepRoas.toFixed(0)}%</strong></div>
          <div class="calc-res-row"><span>광고 반영 순이익</span><strong style="color:${isProfit ? "var(--success)" : "var(--accent)"};">${isProfit ? "+" : ""}${netProfit.toFixed(1)}만 원</strong></div>
          <p class="calc-res-note">${isProfit ? "✅ 손익분기점을 넘긴 흑자 캠페인이에요!" : "⚠️ 매출이 나와도 광고비 포함 시 적자 상태예요. 소재 개선이나 단가/객단가 상향이 필요해요!"}</p>`;
      };
      container.querySelectorAll("input").forEach((i) => i.addEventListener("input", update));
      update();
      return;
    }

    if (tab === "cbm") {
      container.innerHTML = `
        <div class="tool-form-box">
          <div class="calc-grid-3">
            <div>
              <label class="tool-label" for="cW">가로 (cm)</label>
              <input type="number" id="cW" class="tool-input" value="40" inputmode="decimal" />
            </div>
            <div>
              <label class="tool-label" for="cD">세로 (cm)</label>
              <input type="number" id="cD" class="tool-input" value="30" inputmode="decimal" />
            </div>
            <div>
              <label class="tool-label" for="cH">높이 (cm)</label>
              <input type="number" id="cH" class="tool-input" value="25" inputmode="decimal" />
            </div>
          </div>
          <div class="calc-grid-2">
            <div>
              <label class="tool-label" for="cCtn">총 박스 수 (CTN)</label>
              <input type="number" id="cCtn" class="tool-input" value="200" inputmode="numeric" />
            </div>
            <div>
              <label class="tool-label" for="cGw">박스당 G.W (kg)</label>
              <input type="number" id="cGw" class="tool-input" value="8.5" inputmode="decimal" />
            </div>
          </div>
        </div>
        <div class="calc-result-card" id="cCbmOut"></div>`;
      const update = () => {
        const w = Number(container.querySelector("#cW").value) || 0;
        const d = Number(container.querySelector("#cD").value) || 0;
        const h = Number(container.querySelector("#cH").value) || 0;
        const ctn = Number(container.querySelector("#cCtn").value) || 0;
        const gw = Number(container.querySelector("#cGw").value) || 0;
        const unitCbm = (w / 100) * (d / 100) * (h / 100);
        const totalCbm = unitCbm * ctn;
        const totalGw = gw * ctn;
        let rec = "📦 LCL (혼적) 추천 — 소량 물량";
        if (totalCbm >= 45) rec = "🚢 40FT FCL 추천 (약 20PLT / 55~58 CBM)";
        else if (totalCbm >= 15) rec = "🚢 20FT FCL 추천 (약 10PLT / 25~28 CBM)";
        container.querySelector("#cCbmOut").innerHTML = `
          <div class="calc-res-row"><span>총 화물 부피 (CBM)</span><strong>${totalCbm.toFixed(2)} CBM</strong></div>
          <div class="calc-res-row"><span>총 중량 (Total G.W)</span><strong>${totalGw.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg</strong></div>
          <div class="calc-res-row"><span>박스당 부피</span><strong>${unitCbm.toFixed(4)} CBM</strong></div>
          <p class="calc-res-note">💡 <strong>${rec}</strong></p>`;
      };
      container.querySelectorAll("input").forEach((i) => i.addEventListener("input", update));
      update();
      return;
    }

    if (tab === "wos") {
      container.innerHTML = `
        <div class="tool-form-box">
          <div class="calc-grid-2">
            <div>
              <label class="tool-label" for="cStock">현재 가용 재고 (개)</label>
              <input type="number" id="cStock" class="tool-input" value="1200" inputmode="numeric" />
            </div>
            <div>
              <label class="tool-label" for="cWeekly">주간 평균 판매량 (개)</label>
              <input type="number" id="cWeekly" class="tool-input" value="250" inputmode="numeric" />
            </div>
          </div>
          <div class="calc-grid-2">
            <div>
              <label class="tool-label" for="cLead">리드타임 (주)</label>
              <input type="number" id="cLead" class="tool-input" value="4" inputmode="decimal" />
            </div>
            <div>
              <label class="tool-label" for="cSafety">안전재고 목표 (주)</label>
              <input type="number" id="cSafety" class="tool-input" value="2" inputmode="decimal" />
            </div>
          </div>
        </div>
        <div class="calc-result-card" id="cWosOut"></div>`;
      const update = () => {
        const stock = Number(container.querySelector("#cStock").value) || 0;
        const weekly = Number(container.querySelector("#cWeekly").value) || 0;
        const lead = Number(container.querySelector("#cLead").value) || 0;
        const safety = Number(container.querySelector("#cSafety").value) || 0;
        const out = container.querySelector("#cWosOut");
        if (weekly <= 0) {
          out.innerHTML = `<p class="calc-res-note" style="border:none;margin:0;padding:0;">주간 판매량을 입력해 주세요.</p>`;
          return;
        }
        const wos = stock / weekly;
        const rop = Math.round(weekly * (lead + safety));
        let status = "✅ 재고 여유 있어요! 아직 발주 전입니다.";
        let color = "var(--success)";
        if (stock <= rop) {
          status = `🚨 지금 즉시 발주 필요! (발주점 ${rop.toLocaleString()}개 이하 도달)`;
          color = "var(--accent)";
        } else if (stock <= rop * 1.2) {
          status = "⚠️ 곧 발주 시점이에요! 협력사 생산 일정을 미리 체크하세요.";
          color = "var(--warn)";
        }
        out.innerHTML = `
          <div class="calc-res-row"><span>현재 WOS (재고 보유 주수)</span><strong style="color:${color};">${wos.toFixed(1)}주</strong></div>
          <div class="calc-res-row"><span>권장 발주점 (ROP)</span><strong>${rop.toLocaleString()}개</strong></div>
          <p class="calc-res-note">${status}</p>`;
      };
      container.querySelectorAll("input").forEach((i) => i.addEventListener("input", update));
      update();
    }
  }

  // --- 3편 실전 카톡/메일 상황극 시뮬레이션 ---
  const SIMULATIONS = [
    {
      id: "sim-japan",
      badge: "🇯🇵 일본 수출 미션",
      title: "일본 수출 10PLT FCL 긴급 출고 작전",
      desc: "창고 스페이스 확인부터 사진 검수, 유니패스 선적등록까지 실수 없이 완수해 보세요!",
      turns: [
        {
          sender: "🏭 브랜드사 담당자",
          msg: "안녕하세요! 요청하신 일본 수출 물량 10팔레트, 3주 뒤 월요일에 입고 가능할 것 같습니다. 바로 배 잡으실 건가요?",
          options: [
            {
              text: "네! 바로 포워더에 20FT FCL 부킹부터 걸어둘게요!",
              score: 1,
              good: false,
              feedback: "잠깐! 일본 출고용 톡방에서 현지 창고 스페이스 OK 회신을 먼저 받아야 해요. 창고가 꽉 차 있으면 도착 후 보관료가 터질 수 있어요!"
            },
            {
              text: "일정 감사합니다! 일본 창고 스페이스 OK 확인 및 경영기획실 FOB 단가 컨펌 후 20FT FCL 부킹 진행할게요. 입고 2주 전에 일정 재확인 부탁드리며, 입고 전 제품·패킹 사진 6종도 꼭 부탁드려요!",
              score: 3,
              good: true,
              feedback: "완벽한 실무 대응! ① 일본 창고 OK 확인 ② 엔저 이슈 FOB 단가 컨펌 ③ 20FT(10PLT) 사전 부킹 ④ 출고 전 사진 6종 사전 요청까지 한 번에 짚었어요 👏"
            },
            {
              text: "아직 3주 남았으니 출고 3일 전에 천천히 연락드릴게요.",
              score: 0,
              good: false,
              feedback: "FCL(20FT)은 2~3주 전 미리 스페이스를 확보해야 해요! 3일 전에 부킹하면 선복이 없어 납기가 크게 밀립니다."
            }
          ]
        },
        {
          sender: "📦 3PL 물류창고 담당자",
          msg: "최종 확정 패킹리스트 전달드립니다! 쉬핑마크 부착 완료했고 오늘 오후 포워더 상차 예정이에요. 이제 일본에 뭐 보내실 건가요?",
          options: [
            {
              text: "최종 CI/PL만 메일로 보내면 끝 아닌가요?",
              score: 1,
              good: false,
              feedback: "아쉬워요! 일본 선적통지(船積通知)에는 최종 CI/PL뿐만 아니라 출고 전 받은 ‘제품·패킹 사진’과 ‘체크리스트’가 꼭 함께 들어가야 해요!"
            },
            {
              text: "확정 PL과 CI 숫자(G.W > N.W, 총액) 크로스체크 후, 제품사진 + 최종 CI/PL + 체크리스트를 묶어 일본 지사 선적통지 발송하겠습니다!",
              score: 3,
              good: true,
              feedback: "센스 만점! 크로스체크 + 선적통지 필수 3종 세트(제품사진, 최종 CI/PL, 체크리스트)까지 완벽해요 ✨"
            },
            {
              text: "일본 도착한 뒤에 현지에서 물어보면 그때 보낼게요.",
              score: 0,
              good: false,
              feedback: "선적통지를 미리 보내야 일본 현지에서 수입 통관과 창고 입고 준비를 제때 할 수 있어요!"
            }
          ]
        },
        {
          sender: "💼 재무부 & 물류팀",
          msg: "관세사무소에서 수출신고필증 나왔습니다! 이제 내부 정산과 시스템 마무리를 어떻게 처리하실 건가요?",
          options: [
            {
              text: "재무부 폴더에 ‘선적일자_수출처_국가_수출필증 내 금액’ 규칙으로 CI·필증 올리고, 구매확인서/현황판 업데이트 → 물류팀 연락 시 주문등록 → 유니패스 출항일 확인 후 선적등록까지 완료할게요!",
              score: 3,
              good: true,
              feedback: "3년차급 마무리! 폴더명 규칙, 구매확인서, 유니패스 선적등록, 선적현황판 체크까지 단 하나도 안 놓쳤어요 🏆"
            },
            {
              text: "수출신고필증 나왔으니 어제 날짜로 바로 선적등록하고 끝낼게요!",
              score: 1,
              good: false,
              feedback: "수출신고필증 발급일과 실제 출항일(선적일)은 다를 수 있어요! 반드시 유니패스(UNI-PASS)에서 실제 선적일을 확인한 뒤 등록해야 해요."
            },
            {
              text: "파일은 제 컴퓨터에만 저장해 두고 선적현황판은 다음 달에 적을게요.",
              score: 0,
              good: false,
              feedback: "재무부 Share 폴더 업로드와 구매확인서·선적현황판 업데이트가 밀리면 영세율 정산에 큰 차질이 생깁니다!"
            }
          ]
        }
      ]
    },
    {
      id: "sim-oy",
      badge: "🛍️ 올영세일 위기 미션",
      title: "올영세일 기획세트 생산 지연 대처하기",
      desc: "행사 10일 전 협력사 생산 지연 통보! 유통사 MD의 신뢰를 지키며 위기를 돌파해 보세요.",
      turns: [
        {
          sender: "🏭 협력사 공장 담당자",
          msg: "죄송합니다! 기획세트 부자재 입고가 밀려서 예정일보다 3일 늦게 출고될 것 같아요. 올영세일 첫날 입고 마감에 딱 하루 늦어질 듯합니다...",
          options: [
            {
              text: "일단 기다려보고 입고 당일 아침에 MD님께 죄송하다고 연락하자.",
              score: 0,
              good: false,
              feedback: "당일 통보는 MD가 가장 싫어하는 최악의 대응이에요! Bad News First(나쁜 소식일수록 즉시 + 대안 제시)가 철칙입니다."
            },
            {
              text: "지금 즉시 MD님께 사전 공유하면서 ① 먼저 확보된 물량 1차 분할 입고 / ② 본품 단독 선출고 등 선택지 2가지를 함께 제안드릴게요!",
              score: 3,
              good: true,
              feedback: "일잘러의 정석! 지연 사실과 함께 구체적 선택지(분할 출고 등)를 선제 제안하면 오히려 MD님의 신뢰를 얻습니다 👏"
            },
            {
              text: "협력사 탓이니까 MD님께 협력사 번호를 넘겨서 직접 해결하시게 하자.",
              score: 0,
              good: false,
              feedback: "중간 컨트롤 타워가 바로 벤더사의 존재 이유입니다! 책임을 넘기지 말고 우리가 대안을 만들어 조율해야 해요."
            }
          ]
        },
        {
          sender: "🎨 디자인팀 / 대행사",
          msg: "올영세일 매대 POP 시안 나왔습니다! 후킹 문구로 ‘여드름 완치! 손상 피부 즉각 재생 크림’이라고 크게 넣었는데 컨펌 부탁드려요!",
          options: [
            {
              text: "오! 엄청 눈에 띄네요! 그대로 바로 인쇄 넘기세요!",
              score: 0,
              good: false,
              feedback: "위험해요!! ‘완치·치료·재생’은 화장품 표시광고법 위반(의약품 오인 표현)으로 식약처 행정처분 대상입니다!"
            },
            {
              text: "표시광고법 위반 소지가 있어요! ‘여드름성 피부 사용 적합 · 3초 진정 장벽 케어 (임상 테스트 완료)’처럼 합법적이면서 매력적인 소구 문구로 수정할게요!",
              score: 3,
              good: true,
              feedback: "마케팅 감각 + 법규 센스까지 완벽! 안전한 소구 문구와 증거(임상)를 조합해 전환율까지 챙겼어요 ✨"
            },
            {
              text: "글씨는 다 빼고 제품 사진만 작게 넣어주세요.",
              score: 1,
              good: false,
              feedback: "오프라인 매대에서는 1초 안에 시선을 잡는 후킹·소구 문구와 혜택(할인가/1위 마크)이 Sell-out을 좌우합니다!"
            }
          ]
        },
        {
          sender: "🛍️ 유통사 MD",
          msg: "덕분에 올영세일 대박 났어요! 행사 끝나고 정산할 건데, 저번에 전화로 할인 분담금 브랜드랑 5:5 하기로 하신 거 맞죠?",
          options: [
            {
              text: "네, 통화 직후 보내드린 합의 요약 메일 기준으로 정산서 드리고, 이번 행사 판매율·성장률·다음 행사 제안 담은 1페이지 결과 리포트도 함께 전달드릴게요!",
              score: 3,
              good: true,
              feedback: "완벽한 클로징! 요약 메일로 분쟁을 예방하고, 1페이지 결과 리포트로 다음 대형 행사까지 자연스럽게 예약했어요 🏆"
            },
            {
              text: "어… 전화로 6:4였던 것 같은데 기억이 잘 안 나네요.",
              score: 0,
              good: false,
              feedback: "구두 합의 후 요약 메일을 남기지 않으면 정산 시점에 반드시 분쟁이 생깁니다. 앞으로는 통화 직후 3줄 메일 필수!"
            },
            {
              text: "정산은 재무팀이 알아서 하겠죠. 저는 이제 손 뗄게요!",
              score: 1,
              good: false,
              feedback: "행사 분담금 정산과 결과 리포트 공유까지 끝내야 다음 발주(PO)로 이어집니다!"
            }
          ]
        }
      ]
    },
    {
      id: "sim-nego",
      badge: "🤝 3년차 협상·클레임 미션",
      title: "해외 바이어 파손 클레임 & 5% 단가 인하 요구",
      desc: "까다로운 해외 바이어의 파손 컴플레인과 가격 인하 압박을 3년차 프로처럼 해결해 보세요!",
      turns: [
        {
          sender: "🌎 미국 바이어",
          msg: "방금 도착한 화물 중 15개(약 $90)가 파손됐습니다! 당장 항공 특송으로 15개 다시 보내주세요!",
          options: [
            {
              text: "네 죄송합니다! 운임 $250 들더라도 오늘 바로 항공 특송으로 15개 쏠게요!",
              score: 1,
              good: false,
              feedback: "물건값($90)보다 항공 운임($250)이 거의 3배예요! 비용 효율을 따져 더 합리적인 대안을 제시하는 게 프로입니다."
            },
            {
              text: "불편 드려 죄송합니다! 빠른 처리를 위해 외박스·파손 사진과 Lot 확인 후, $90는 Credit Note로 다음 발주에서 차감하거나 다음 선적에 무상(FOC) 15개 합포해 드리면 어떨까요?",
              score: 3,
              good: true,
              feedback: "정확한 증빙 확보 + 비용 효율적인 보상안(Credit Note / 다음 선적 FOC 합포) 제시! 완벽한 3년차 대응이에요 👏"
            },
            {
              text: "FOB 조건이니까 배에 실은 뒤 파손은 저희 책임 아닙니다.",
              score: 0,
              good: false,
              feedback: "원칙만 내세우면 거래 관계가 깨집니다. 먼저 원인을 확인(출고 불량 vs 운송 파손)하고 협력적인 해결책을 찾아야 해요."
            }
          ]
        },
        {
          sender: "🌎 미국 바이어",
          msg: "좋습니다, Credit Note로 처리하죠. 대신 다음 달 2,000개 재발주 넣을 텐데 공급가를 지금보다 5% 깎아주세요.",
          options: [
            {
              text: "거래 끊기면 안 되니까 아무 조건 없이 바로 5% 깎아드릴게요!",
              score: 0,
              good: false,
              feedback: "공짜 양보는 절대 금물! 한 번 조건 없이 깎아주면 다음 발주마다 계속 추가 인하를 요구하게 됩니다."
            },
            {
              text: "2,000개에서는 5% 인하가 어렵습니다. 대신 발주 수량을 5,000개 구간(Tiered Pricing)으로 늘려주시거나, 연간 목표 달성 시 3% 볼륨 리베이트 조건으로 맞춰드릴 수 있습니다!",
              score: 3,
              good: true,
              feedback: "Give & Take(조건부 교환)의 정석! 기본 단가 질서를 지키면서도 수량 증대나 연간 리베이트로 Win-Win 구조를 만들었어요 ✨"
            },
            {
              text: "절대 안 됩니다. 그냥 다른 회사 제품 알아보세요.",
              score: 0,
              good: false,
              feedback: "감정적 거절 대신 구간별 단가표나 결제 조건 단축 같은 대안을 제시해야 협상이 이어집니다!"
            }
          ]
        },
        {
          sender: "📊 내부 경영진 보고",
          msg: "이번 미국 바이어 재발주 건, 5,000개 대량 발주로 커졌네요! 물류비 줄이고 공헌이익(CM)을 더 끌어올릴 아이디어가 있을까요?",
          options: [
            {
              text: "물량이 커졌으니 기존 LCL(혼적) 대신 20FT FCL로 통합 선적해 개당 물류비를 낮추고, 결제 조건도 Net 60에서 선금 30% + 선적 전 잔금 70%로 조율해 현금흐름을 개선하겠습니다!",
              score: 3,
              good: true,
              feedback: "완벽한 3년차 에이스 보고!! 물류 효율(FCL 전환)과 현금흐름(결제 조건)까지 동시에 챙기는 시야가 돋보여요 🏆"
            },
            {
              text: "매출만 커졌으니 물류비나 결제 조건은 신경 안 써도 될 것 같아요.",
              score: 0,
              good: false,
              feedback: "Top-line(매출)이 커질수록 물류비와 현금흐름(운전자본) 관리가 Bottom-line(순이익)을 결정합니다!"
            },
            {
              text: "앞으로도 계속 소량 항공(Air)으로 나눠서 보낼게요.",
              score: 0,
              good: false,
              feedback: "대량 물량을 항공으로 나누면 물류비 폭탄으로 공헌이익이 마이너스가 될 수 있어요!"
            }
          ]
        }
      ]
    }
  ];

  // --- 최초 1회 온보딩 튜토리얼 4장 ---
  const TUTORIAL_SLIDES = [
    {
      emoji: "👋",
      title: "환영해요! 벤더노트(VendorNote)",
      body: "상단 <strong>[단계 선택 ▾]</strong>에서 Lv.1 입문부터 Lv.5 3년차 프로, 그리고 <strong>🇯🇵 일본 수출 12단계</strong>까지 원하는 단계를 골라 공부할 수 있어요. 매일 1분씩 들러 🔥 연속 학습 스트릭을 쌓아보세요!"
    },
    {
      emoji: "🗺️",
      title: "업무 흐름 파악 & 나만의 회사 메모",
      body: "<strong>[흐름]</strong> 탭에서 상황별 업무 순서와 필수 서류를 한눈에 보고, <strong>[용어검색]</strong>에서 회의 중 모르는 단어를 2초 만에 찾으세요. 카드마다 <strong>📝 내 회사 메모</strong>를 남겨 나만의 수첩으로 쓸 수 있어요!"
    },
    {
      emoji: "🛠️",
      title: "회사 책상에서 바로 쓰는 실무 도구",
      body: "<strong>[홈]</strong> 화면의 <strong>📅 역산 스케줄러</strong>에 출고일만 넣으면 오늘 할 일이 자동 계산되고, <strong>🧮 실무 1초 계산기</strong>로 마진·ROAS·CBM·WOS를 바로 계산할 수 있어요!"
    },
    {
      emoji: "✨",
      title: "퀴즈·상황극 & 언제든 AI에게 질문!",
      body: "<strong>[퀴즈]</strong> 탭에서 10문제 빠른 퀴즈, 자동 오답 노트, 카톡 실전 상황극을 즐겨보세요. 헷갈리는 게 생기면 오른쪽 아래 <strong>✨ 플로팅 버튼</strong>으로 ChatGPT·Gemini에게 바로 물어볼 수 있어요!"
    }
  ];

  // --- 단계 정복 축하 배지 (level 번호 기준 매칭) ---
  const LEVEL_REWARDS = {
    1: {
      title: "Lv.1 입문 완벽 정복!",
      msg: "가장 막막했던 벤더사 기본 흐름과 서류·용어를 모두 뚫었어요! 이제 회의에서 영어 약자가 들려도 당황하지 않을 거예요 👏",
      coupon: "🍽️ 달성 보상: 오늘 저녁 맛있는 특식 디너 쿠폰!"
    },
    2: {
      title: "Lv.2 실무 적응 완료!",
      msg: "마진·BEP·행사 분담금·HS Code까지 완벽하게 익혔어요! 이제 혼자서도 행사와 출고를 척척 돌릴 수 있어요 ✨",
      coupon: "☕ 달성 보상: 달달한 디저트 & 커피 타임 쿠폰!"
    },
    3: {
      title: "Lv.3 도약 마스터!",
      msg: "결품 방어(WOS)부터 클레임 대응, 체선료·Surrender B/L까지! 돌발 상황이 와도 침착하게 해결하는 에이스가 됐어요 💪",
      coupon: "🎬 달성 보상: 보고 싶은 영화 + 팝콘 풀코스 쿠폰!"
    },
    4: {
      title: "Lv.4 주니어 에이스 등극!",
      msg: "MD 제안서, 채널 공략, 후킹/소구 카피와 광고법까지 섭렵했어요! 이제 매출을 직접 만드는 실무자예요 🔥",
      coupon: "💐 달성 보상: 기분 전환 힐링 데이트 쿠폰!"
    },
    5: {
      title: "Lv.5 3년차 프로 완성!",
      msg: "협상, 계약, 공헌이익 P&L, 연간 브랜드 전략까지 모두 정복했어요! 어디 가도 인정받는 진짜 프로 실무자 탄생 🏆",
      coupon: "🥂 달성 보상: 근사한 레스토랑 기념 디너 풀코스 쿠폰!"
    },
    6: {
      title: "🇯🇵 일본 수출 실무 마스터!",
      msg: "입고 재확인부터 사진 6종, 선적통지, 유니패스 선적등록, 재무 폴더 규칙까지 완벽 숙지! 이제 일본 수출 건은 눈 감고도 처리할 거예요 🌟",
      coupon: "🍣 달성 보상: 맛있는 초밥 / 오마카세 쿠폰!"
    }
  };

  return {
    SCHEDULER_PRESETS,
    computeSchedule,
    renderCalculator,
    SIMULATIONS,
    TUTORIAL_SLIDES,
    LEVEL_REWARDS
  };
})();
