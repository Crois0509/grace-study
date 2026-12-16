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

  // --- 단계별 카톡/메일 상황극 시뮬레이션 (sims.js에서 6단계 × 10상황 로드) ---
  const SIMULATIONS = window.VENDOR_SIMS || [];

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
