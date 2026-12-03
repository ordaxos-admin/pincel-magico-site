"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SchoolFinanceFormOptions, SchoolFinanceOverview } from "@/lib/supabase/school-finance";
import styles from "./school-finance-workspace.module.css";

type Props = {
  schoolSlug: string;
  canApprove: boolean;
  overview: SchoolFinanceOverview;
  onChanged: () => void;
};

type FinanceOptionsPayload = { options: SchoolFinanceFormOptions };
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const currentCompetence = () => localDate().slice(0,7);
const nextMonthStart = () => {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return next.getFullYear()+"-"+String(next.getMonth()+1).padStart(2,"0")+"-01";
};
const money = (v: number) => v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const today = localDate();

export default function SchoolFinanceTransactions({schoolSlug,canApprove,overview,onChanged}:Props) {
  const [options,setOptions]=useState<SchoolFinanceFormOptions>({students:[],vendors:[],expenseCategories:[]});
  const [loadingOptions,setLoadingOptions]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const paymentRequestId=useRef<string|null>(null);

  const [studentId,setStudentId]=useState("");
  const [planDescription,setPlanDescription]=useState("Mensalidade escolar");
  const [planAmount,setPlanAmount]=useState("480");
  const [planDiscount,setPlanDiscount]=useState("0");
  const [planDueDay,setPlanDueDay]=useState("10");
  const [planStart,setPlanStart]=useState(today);
  const [contractNumber,setContractNumber]=useState("");
  const [competence,setCompetence]=useState(currentCompetence());
  const [contractReason,setContractReason]=useState("");
  const [endEffectiveOn,setEndEffectiveOn]=useState(nextMonthStart());
  const [termPlanId,setTermPlanId]=useState("");
  const [termDescription,setTermDescription]=useState("");
  const [termMonthlyAmount,setTermMonthlyAmount]=useState("");
  const [termDiscountAmount,setTermDiscountAmount]=useState("0");
  const [termDueDay,setTermDueDay]=useState("10");
  const [termEffectiveMonth,setTermEffectiveMonth]=useState(nextMonthStart().slice(0,7));
  const [termReason,setTermReason]=useState("");

  const [chargeId,setChargeId]=useState("");
  const [voidChargeId,setVoidChargeId]=useState("");
  const [voidReason,setVoidReason]=useState("");
  const [paymentAmount,setPaymentAmount]=useState("");
  const [paymentDate,setPaymentDate]=useState(today);
  const [paymentMethod,setPaymentMethod]=useState("pix");
  const [cashAccountId,setCashAccountId]=useState("");
  const [paymentNote,setPaymentNote]=useState("");

  const [vendorLegal,setVendorLegal]=useState("");
  const [vendorDisplay,setVendorDisplay]=useState("");
  const [vendorTax,setVendorTax]=useState("");
  const [vendorEmail,setVendorEmail]=useState("");
  const [vendorPhone,setVendorPhone]=useState("");

  const [payableVendor,setPayableVendor]=useState("");
  const [payableCategory,setPayableCategory]=useState("");
  const [payableDocument,setPayableDocument]=useState("");
  const [payableDescription,setPayableDescription]=useState("");
  const [payableCompetence,setPayableCompetence]=useState(today.slice(0,7)+"-01");
  const [payableAmount,setPayableAmount]=useState("");
  const [payableDue,setPayableDue]=useState(today);
  const [settlePayableId,setSettlePayableId]=useState("");
  const [settleAmount,setSettleAmount]=useState("");
  const [settleDate,setSettleDate]=useState(today);
  const [settleAccountId,setSettleAccountId]=useState("");

  const [accountCode,setAccountCode]=useState("");
  const [accountName,setAccountName]=useState("");
  const [accountType,setAccountType]=useState("bank");
  const [openingBalance,setOpeningBalance]=useState("0");
  const [openingDate,setOpeningDate]=useState(today);
  const [bankName,setBankName]=useState("");
  const [accountReference,setAccountReference]=useState("");

  const loadOptions=useCallback(async(signal?:AbortSignal)=>{
    setLoadingOptions(true);
    try {
      const response=await fetch(`/${encodeURIComponent(schoolSlug)}/api/finance/options`,{
        cache:"no-store",headers:{Accept:"application/json"},signal,
      });
      const payload=await response.json().catch(()=>null) as FinanceOptionsPayload|null;
      if(!response.ok) throw new Error((payload as unknown as {error?:string}|null)?.error??"Não foi possível carregar as opções.");
      if(!payload?.options) throw new Error("Resposta de opções inválida.");
      setOptions(payload.options);
      setStudentId((current)=>current||payload.options.students[0]?.id||"");
      setPayableVendor((current)=>current||payload.options.vendors[0]?.id||"");
      setPayableCategory((current)=>current||payload.options.expenseCategories[0]?.id||"");
    } catch(cause) {
      if(!signal?.aborted) setError(cause instanceof Error?cause.message:"Falha ao carregar opções.");
    } finally {
      if(!signal?.aborted) setLoadingOptions(false);
    }
  },[schoolSlug]);

  useEffect(()=>{
    const controller=new AbortController();
    void loadOptions(controller.signal);
    return ()=>controller.abort();
  },[loadOptions]);

  const openCharges=useMemo(()=>overview.receivableCharges.filter(x=>x.balance>0 && x.status!=="draft" && x.status!=="void"),[overview.receivableCharges]);
  const activeAccounts=useMemo(()=>overview.cashAccounts.filter(x=>x.isActive),[overview.cashAccounts]);
  const openPayables=useMemo(()=>overview.payables.filter(x=>x.balance>0 && ["approved","partially_paid","overdue"].includes(x.status)),[overview.payables]);
  const draftPlans=useMemo(()=>overview.billingPlans.filter(x=>x.status==="draft"),[overview.billingPlans]);
  const manageablePlans=useMemo(()=>overview.billingPlans.filter(x=>["active","suspended"].includes(x.status)),[overview.billingPlans]);
  const scheduledTermVersions=useMemo(()=>overview.billingPlanTermVersions.filter(x=>x.effectiveOn>today).slice().sort((a,b)=>a.effectiveOn.localeCompare(b.effectiveOn)),[overview.billingPlanTermVersions]);
  const selectedTermPlan=overview.billingPlans.find(x=>x.id===termPlanId);
  const voidableCharges=useMemo(()=>overview.receivableCharges.filter(x=>["issued","overdue"].includes(x.status)&&!x.hasPaymentHistory),[overview.receivableCharges]);
  const selectedVoidCharge=voidableCharges.find(x=>x.id===voidChargeId);
  const draftPayables=useMemo(()=>overview.payables.filter(x=>x.status==="draft"),[overview.payables]);

  useEffect(()=>{setChargeId((current)=>openCharges.some(x=>x.id===current)?current:openCharges[0]?.id??"");},[openCharges]);
  useEffect(()=>{setVoidChargeId((current)=>voidableCharges.some(x=>x.id===current)?current:"");},[voidableCharges]);
  useEffect(()=>{setCashAccountId((current)=>activeAccounts.some(x=>x.id===current)?current:activeAccounts[0]?.id??"");},[activeAccounts]);
  useEffect(()=>{setSettleAccountId((current)=>activeAccounts.some(x=>x.id===current)?current:activeAccounts[0]?.id??"");},[activeAccounts]);
  useEffect(()=>{setSettlePayableId((current)=>openPayables.some(x=>x.id===current)?current:openPayables[0]?.id??"");},[openPayables]);

  const runAction=async(action:string,data:Record<string,unknown>)=>{
    setBusy(true);setError("");setMessage("");
    try {
      const response=await fetch(`/${encodeURIComponent(schoolSlug)}/api/finance/actions`,{
        method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},
        body:JSON.stringify({action,...data}),
      });
      const payload=await response.json().catch(()=>null) as {error?:string;id?:string;created?:number}|null;
      if(!response.ok) throw new Error(payload?.error??"A operação financeira não foi concluída.");
      if(action==="generate_monthly_charges") setMessage(`${payload?.created??0} mensalidade(s) emitida(s) para ${competence}. Repetições não duplicam cobranças.`);
      else setMessage("Operação registrada com sucesso na base financeira oficial.");
      onChanged();
      await loadOptions();
      return payload;
    } catch(cause) {
      setError(cause instanceof Error?cause.message:"Falha ao registrar a operação.");
      return null;
    } finally {setBusy(false);}
  };

  const createPlan=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    void runAction("create_billing_plan",{
      studentId,description:planDescription,monthlyAmount:Number(planAmount),discountAmount:Number(planDiscount),
      dueDay:Number(planDueDay),startsOn:planStart,endsOn:null,contractNumber:contractNumber||null,billingFrequency:"monthly",
    }).then((result)=>{if(result){setContractNumber("");}});
  };
  const generateCharges=()=>void runAction("generate_monthly_charges",{competence});
  const openTermEditor=(plan:SchoolFinanceOverview["billingPlans"][number])=>{
    setTermPlanId(plan.id);
    setTermDescription(plan.description);
    setTermMonthlyAmount(String(plan.monthlyAmount));
    setTermDiscountAmount(String(plan.discountAmount));
    setTermDueDay(String(plan.dueDay));
    setTermEffectiveMonth(nextMonthStart().slice(0,7));
    setTermReason("");
  };
  const schedulePlanTerms=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(!termPlanId)return;
    void runAction("schedule_billing_plan_terms",{
      planId:termPlanId,effectiveOn:termEffectiveMonth,description:termDescription,
      monthlyAmount:Number(termMonthlyAmount),discountAmount:Number(termDiscountAmount),
      dueDay:Number(termDueDay),reason:termReason,
    }).then((result)=>{if(result){setTermPlanId("");setTermReason("");}});
  };
  const changePlanStatus=(planId:string,planAction:"suspend"|"resume"|"end")=>{
    void runAction("change_billing_plan_status",{
      planId,planAction,effectiveOn:planAction==="end"?endEffectiveOn:null,reason:contractReason,
    }).then((result)=>{if(result)setContractReason("");});
  };
  const voidCharge=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(!voidChargeId)return;
    void runAction("void_charge",{chargeId:voidChargeId,reason:voidReason})
      .then((result)=>{if(result){setVoidChargeId("");setVoidReason("");}});
  };
  const receivePayment=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(!paymentRequestId.current) paymentRequestId.current=crypto.randomUUID();
    void runAction("record_payment",{
      chargeId,amount:Number(paymentAmount),paidAt:paymentDate,paymentMethod,cashAccountId,
      requestId:paymentRequestId.current,note:paymentNote||null,
    }).then((result)=>{if(result){paymentRequestId.current=null;setPaymentAmount("");setPaymentNote("");}});
  };
  const createVendor=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    void runAction("create_vendor",{
      legalName:vendorLegal,displayName:vendorDisplay||null,taxIdentifier:vendorTax||null,
      email:vendorEmail||null,phone:vendorPhone||null,
    }).then((result)=>{if(result){setVendorLegal("");setVendorDisplay("");setVendorTax("");setVendorEmail("");setVendorPhone("");}});
  };
  const createPayable=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    void runAction("create_payable",{
      vendorId:payableVendor||null,categoryId:payableCategory||null,documentNumber:payableDocument||null,
      description:payableDescription,competence:payableCompetence,amount:Number(payableAmount),dueOn:payableDue,
    }).then((result)=>{if(result){setPayableDocument("");setPayableDescription("");setPayableAmount("");}});
  };
  const settlePayable=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    void runAction("settle_payable",{
      payableId:settlePayableId,amount:Number(settleAmount),paidAt:settleDate,
      paymentMethod,cashAccountId:settleAccountId,
    }).then((result)=>{if(result)setSettleAmount("");});
  };
  const createAccount=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    void runAction("create_cash_account",{
      code:accountCode,name:accountName,accountType,openingBalance:Number(openingBalance),
      openingBalanceDate:openingDate,bankName:bankName||null,accountReference:accountReference||null,
    }).then((result)=>{if(result){setAccountCode("");setAccountName("");setOpeningBalance("0");setBankName("");setAccountReference("");}});
  };

  return (
    <section className={styles.transactionPanel}>
      <div className={styles.transactionHeader}>
        <div><h2>Operações financeiras</h2><p>Registre operações pela camada transacional oficial. Cada confirmação atualiza os livros financeiros na mesma transação.</p></div>
        <button className={styles.secondaryButton} type="button" onClick={()=>void loadOptions()} disabled={busy||loadingOptions}>Atualizar opções</button>
      </div>
      {(message||error) && <p className={error?styles.transactionError:styles.transactionNotice} role="status">{error||message}</p>}
      {loadingOptions && <p className={styles.formHint}>Carregando estudantes, fornecedores e categorias...</p>}

      <div className={styles.transactionGrid}>
        <article className={styles.transactionCard}>
          <h3>Novo contrato mensal</h3>
          <p>O contrato entra como rascunho. A Direção aprova antes de gerar cobranças.</p>
          <form className={styles.transactionForm} onSubmit={createPlan}>
            <label>Estudante<select required value={studentId} onChange={e=>setStudentId(e.target.value)} disabled={loadingOptions}><option value="">Selecione</option>{options.students.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label>Descrição<input required maxLength={160} value={planDescription} onChange={e=>setPlanDescription(e.target.value)}/></label>
            <label>Valor mensal (R$)<input required type="number" min="0.01" step="0.01" value={planAmount} onChange={e=>setPlanAmount(e.target.value)}/></label>
            <label>Desconto / bolsa (R$)<input required type="number" min="0" step="0.01" value={planDiscount} onChange={e=>setPlanDiscount(e.target.value)}/></label>
            <label>Dia do vencimento<input required type="number" min="1" max="31" step="1" value={planDueDay} onChange={e=>setPlanDueDay(e.target.value)}/></label>
            <label>Início da vigência<input required type="date" value={planStart} onChange={e=>setPlanStart(e.target.value)}/></label>
            <label>Número do contrato<input maxLength={64} value={contractNumber} onChange={e=>setContractNumber(e.target.value)} placeholder="Opcional"/></label>
            <button className={styles.primaryButton} disabled={busy||loadingOptions||!studentId}>Salvar rascunho do contrato</button>
          </form>
          {draftPlans.length>0 && <div className={styles.approvalList}><strong>Contratos aguardando Direção</strong>{draftPlans.map(x=><div key={x.id}><span>{x.studentName} · {money(x.monthlyAmount-x.discountAmount)}</span>{canApprove&&<button type="button" disabled={busy} onClick={()=>void runAction("approve_billing_plan",{planId:x.id})}>Aprovar</button>}</div>)}</div>}
        </article>

        <article className={styles.transactionCard}>
          <h3>Ciclo de vida dos contratos</h3>
          <p>A suspensão interrompe novas competências. A retomada libera novas cobranças a partir da próxima competência integral (ou da atual, se feita no primeiro dia). O encerramento começa no primeiro dia de uma competência futura; cobranças já emitidas permanecem intactas.</p>
          {canApprove&&<>
            <label>Justificativa da alteração<input required minLength={10} maxLength={500} value={contractReason} onChange={e=>setContractReason(e.target.value)} placeholder="Registre o motivo da decisão da Direção"/></label>
            <label>Encerrar a partir da competência<input required type="month" min={nextMonthStart().slice(0,7)} value={endEffectiveOn.slice(0,7)} onChange={e=>setEndEffectiveOn(e.target.value+"-01")}/></label>
          </>}
          {manageablePlans.length===0 ? <p className={styles.formHint}>Nenhum contrato ativo ou suspenso.</p> : <div className={styles.approvalList}>
            <strong>Contratos ativos e suspensos</strong>
            {manageablePlans.map(plan=><div key={plan.id}>
              <span>{plan.studentName} · {plan.contractNumber??plan.description} · {money(plan.monthlyAmount-plan.discountAmount)} · {plan.status==="active"?"Ativo":"Suspenso"}</span>
              {canApprove&&<span>
                {plan.status==="active"&&<button type="button" disabled={busy} onClick={()=>openTermEditor(plan)}>Alterar condições</button>}
                {plan.status==="active"
                  ? <button type="button" disabled={busy||contractReason.trim().length<10} onClick={()=>changePlanStatus(plan.id,"suspend")}>Suspender</button>
                  : <button type="button" disabled={busy||contractReason.trim().length<10} onClick={()=>changePlanStatus(plan.id,"resume")}>Retomar</button>}
                <button type="button" disabled={busy||contractReason.trim().length<10||!endEffectiveOn} onClick={()=>changePlanStatus(plan.id,"end")}>Encerrar</button>
              </span>}
            </div>)}
          </div>}
          {!canApprove&&<p className={styles.formHint}>Somente a Direção pode suspender, retomar, encerrar ou alterar condições de contratos.</p>}
          {scheduledTermVersions.length>0&&<div className={styles.approvalList}>
            <strong>Alterações contratuais agendadas</strong>
            {scheduledTermVersions.map(version=>{
              const plan=overview.billingPlans.find(x=>x.id===version.billingPlanId);
              return <div key={version.id}>
                <span>{plan?.studentName??"Contrato"} · {version.effectiveOn.slice(0,7)} · {version.description} · {money(version.monthlyAmount-version.discountAmount)} · vence dia {version.dueDay} · {version.reason}</span>
              </div>;
            })}
          </div>}
          {canApprove&&selectedTermPlan&&<form className={styles.transactionForm} onSubmit={schedulePlanTerms}>
            <h4>Nova versão de {selectedTermPlan.studentName}</h4>
            <p className={styles.formHint}>A nova condição vale somente a partir da competência escolhida. Qualquer cobrança já criada nessa competência ou depois impede o agendamento, mesmo que tenha sido anulada; nunca reescrevemos o histórico.</p>
            <label>Competência de início<input required type="month" min={nextMonthStart().slice(0,7)} value={termEffectiveMonth} onChange={e=>setTermEffectiveMonth(e.target.value)}/></label>
            <label>Descrição contratual<input required maxLength={160} value={termDescription} onChange={e=>setTermDescription(e.target.value)}/></label>
            <label>Valor mensal (R$)<input required type="number" min="0.01" step="0.01" value={termMonthlyAmount} onChange={e=>setTermMonthlyAmount(e.target.value)}/></label>
            <label>Desconto / bolsa (R$)<input required type="number" min="0" max={Math.max(0,Number(termMonthlyAmount)-0.01)} step="0.01" value={termDiscountAmount} onChange={e=>setTermDiscountAmount(e.target.value)}/></label>
            <label>Dia do vencimento<input required type="number" min="1" max="31" step="1" value={termDueDay} onChange={e=>setTermDueDay(e.target.value)}/></label>
            <label>Justificativa<input required minLength={10} maxLength={500} value={termReason} onChange={e=>setTermReason(e.target.value)} placeholder="Motivo aprovado pela Direção"/></label>
            <span>
              <button className={styles.primaryButton} disabled={busy||!termDescription.trim()||Number(termMonthlyAmount)<=0||Number(termDiscountAmount)<0||Number(termDiscountAmount)>=Number(termMonthlyAmount)||!Number.isInteger(Number(termDueDay))||Number(termDueDay)<1||Number(termDueDay)>31||termReason.trim().length<10}>Agendar nova versão</button>
              <button type="button" disabled={busy} onClick={()=>setTermPlanId("")}>Cancelar</button>
            </span>
          </form>}
        </article>

        <article className={styles.transactionCard}>
          <h3>Anular cobrança sem recebimento</h3>
          <p>A anulação exige justificativa e gera histórico imutável. Uma cobrança com qualquer recebimento vinculado deve seguir o fluxo de estorno, nunca ser apagada.</p>
          {voidableCharges.length===0 ? <p className={styles.formHint}>Nenhuma cobrança elegível para anulação.</p> : <div className={styles.approvalList}>
            {voidableCharges.map(charge=><div key={charge.id}>
              <span>{charge.studentName} · {charge.referenceCode??charge.description} · {money(charge.balance)}</span>
              <button type="button" disabled={busy} onClick={()=>{setVoidChargeId(charge.id);setVoidReason("");}}>Anular</button>
            </div>)}
          </div>}
          {selectedVoidCharge&&<form className={styles.transactionForm} onSubmit={voidCharge}>
            <label>Motivo da anulação<input required minLength={10} maxLength={500} value={voidReason} onChange={e=>setVoidReason(e.target.value)} placeholder="Explique por que a cobrança deve ser anulada"/></label>
            <button className={styles.primaryButton} disabled={busy||voidReason.trim().length<10}>Confirmar anulação de {selectedVoidCharge.referenceCode??selectedVoidCharge.description}</button>
          </form>}
        </article>

        <article className={styles.transactionCard}>
          <h3>Gerar mensalidades</h3>
          <p>Emite uma cobrança por contrato mensal elegível. A competência e o código de referência impedem duplicações.</p>
          <form className={styles.transactionForm} onSubmit={e=>{e.preventDefault();generateCharges();}}>
            <label>Competência<input required type="month" value={competence} onChange={e=>setCompetence(e.target.value)}/></label>
            <button className={styles.primaryButton} disabled={busy}>Gerar e emitir mensalidades</button>
          </form>
          <h3 className={styles.subheadingTitle}>Receber pagamento</h3>
          <form className={styles.transactionForm} onSubmit={receivePayment}>
            <label>Cobrança<select required value={chargeId} onChange={e=>setChargeId(e.target.value)}><option value="">Selecione</option>{openCharges.map(x=><option key={x.id} value={x.id}>{x.studentName} · {x.referenceCode??x.description} · saldo {money(x.balance)}</option>)}</select></label>
            <label>Valor recebido (R$)<input required type="number" min="0.01" step="0.01" max={openCharges.find(x=>x.id===chargeId)?.balance??undefined} value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)}/></label>
            <label>Data do recebimento<input required type="date" value={paymentDate} onChange={e=>setPaymentDate(e.target.value)}/></label>
            <label>Conta de entrada<select required value={cashAccountId} onChange={e=>setCashAccountId(e.target.value)}><option value="">Selecione</option>{activeAccounts.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label>Meio<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="pix">PIX</option><option value="cash">Dinheiro</option><option value="bank_transfer">Transferência</option><option value="bank_slip">Boleto</option><option value="credit_card">Cartão de crédito</option><option value="debit_card">Cartão de débito</option><option value="other">Outro</option></select></label>
            <label>Observação<input maxLength={500} value={paymentNote} onChange={e=>setPaymentNote(e.target.value)}/></label>
            <button className={styles.primaryButton} disabled={busy||!chargeId||!cashAccountId}>Confirmar recebimento</button>
          </form>
          {activeAccounts.length===0&&<p className={styles.formHint}>Nenhuma conta ativa. A Direção precisa cadastrar uma conta antes de receber pagamentos.</p>}
        </article>

        <article className={styles.transactionCard}>
          <h3>Fornecedores</h3>
          <p>Cadastre fornecedores uma vez e reutilize-os nas obrigações.</p>
          <form className={styles.transactionForm} onSubmit={createVendor}>
            <label>Razão social<input required maxLength={180} value={vendorLegal} onChange={e=>setVendorLegal(e.target.value)}/></label>
            <label>Nome de exibição<input maxLength={120} value={vendorDisplay} onChange={e=>setVendorDisplay(e.target.value)}/></label>
            <label>CNPJ / identificação<input maxLength={32} value={vendorTax} onChange={e=>setVendorTax(e.target.value)}/></label>
            <label>E-mail<input type="email" maxLength={254} value={vendorEmail} onChange={e=>setVendorEmail(e.target.value)}/></label>
            <label>Telefone<input maxLength={32} value={vendorPhone} onChange={e=>setVendorPhone(e.target.value)}/></label>
            <button className={styles.primaryButton} disabled={busy}>Cadastrar fornecedor</button>
          </form>
        </article>

        <article className={styles.transactionCard}>
          <h3>Nova conta a pagar</h3>
          <p>A despesa entra como rascunho. Somente a Direção aprova o compromisso.</p>
          <form className={styles.transactionForm} onSubmit={createPayable}>
            <label>Fornecedor<select value={payableVendor} onChange={e=>setPayableVendor(e.target.value)}><option value="">Sem fornecedor</option>{options.vendors.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label>Categoria<select value={payableCategory} onChange={e=>setPayableCategory(e.target.value)}><option value="">Sem categoria</option>{options.expenseCategories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label>Documento<input maxLength={64} value={payableDocument} onChange={e=>setPayableDocument(e.target.value)}/></label>
            <label>Descrição<input required maxLength={240} value={payableDescription} onChange={e=>setPayableDescription(e.target.value)}/></label>
            <label>Competência<input required type="date" value={payableCompetence} onChange={e=>setPayableCompetence(e.target.value)}/></label>
            <label>Valor total (R$)<input required type="number" min="0.01" step="0.01" value={payableAmount} onChange={e=>setPayableAmount(e.target.value)}/></label>
            <label>Vencimento<input required type="date" value={payableDue} onChange={e=>setPayableDue(e.target.value)}/></label>
            <button className={styles.primaryButton} disabled={busy}>Salvar despesa como rascunho</button>
          </form>
          {draftPayables.length>0&&<div className={styles.approvalList}><strong>Despesas aguardando Direção</strong>{draftPayables.map(x=><div key={x.id}><span>{x.description} · {money(x.totalAmount)}</span>{canApprove&&<button type="button" disabled={busy} onClick={()=>void runAction("approve_payable",{payableId:x.id})}>Aprovar</button>}</div>)}</div>}
        </article>

        <article className={styles.transactionCard}>
          <h3>Baixar conta a pagar</h3>
          <p>Baixa total ou parcial, limitada ao saldo e integrada ao livro de caixa.</p>
          <form className={styles.transactionForm} onSubmit={settlePayable}>
            <label>Despesa<select required value={settlePayableId} onChange={e=>setSettlePayableId(e.target.value)}><option value="">Selecione</option>{openPayables.map(x=><option key={x.id} value={x.id}>{x.description} · saldo {money(x.balance)}</option>)}</select></label>
            <label>Valor pago (R$)<input required type="number" min="0.01" step="0.01" max={openPayables.find(x=>x.id===settlePayableId)?.balance??undefined} value={settleAmount} onChange={e=>setSettleAmount(e.target.value)}/></label>
            <label>Data do pagamento<input required type="date" value={settleDate} onChange={e=>setSettleDate(e.target.value)}/></label>
            <label>Conta de saída<select required value={settleAccountId} onChange={e=>setSettleAccountId(e.target.value)}><option value="">Selecione</option>{activeAccounts.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label>Meio<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="pix">PIX</option><option value="cash">Dinheiro</option><option value="bank_transfer">Transferência</option><option value="bank_slip">Boleto</option><option value="credit_card">Cartão de crédito</option><option value="debit_card">Cartão de débito</option><option value="other">Outro</option></select></label>
            <button className={styles.primaryButton} disabled={busy||!settlePayableId||!settleAccountId}>Registrar pagamento</button>
          </form>
        </article>

        {canApprove&&<article className={styles.transactionCard}>
          <h3>Nova conta de caixa ou banco</h3>
          <p>O saldo inicial é um marco de abertura; os movimentos posteriores vêm do livro de caixa.</p>
          <form className={styles.transactionForm} onSubmit={createAccount}>
            <label>Código<input required maxLength={24} value={accountCode} onChange={e=>setAccountCode(e.target.value)}/></label>
            <label>Nome da conta<input required maxLength={120} value={accountName} onChange={e=>setAccountName(e.target.value)}/></label>
            <label>Tipo<select value={accountType} onChange={e=>setAccountType(e.target.value)}><option value="bank">Banco</option><option value="cash">Caixa físico</option><option value="payment_provider">Provedor de pagamento</option><option value="other">Outro</option></select></label>
            <label>Saldo inicial (R$)<input required type="number" step="0.01" value={openingBalance} onChange={e=>setOpeningBalance(e.target.value)}/></label>
            <label>Data de abertura<input required type="date" value={openingDate} onChange={e=>setOpeningDate(e.target.value)}/></label>
            <label>Banco<input maxLength={120} value={bankName} onChange={e=>setBankName(e.target.value)}/></label>
            <label>Agência / conta<input maxLength={80} value={accountReference} onChange={e=>setAccountReference(e.target.value)}/></label>
            <button className={styles.primaryButton} disabled={busy}>Criar conta financeira</button>
          </form>
        </article>}
      </div>
    </section>
  );
}
