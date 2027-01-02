local cm,m=GetID()
cm.name="邮件铠女"
function cm.initial_effect(c)
	--Union
	local e1=RD.RegisterUnionEffect(c,aux.TRUE,nil,cm.cost,cm.operation)
	e1:SetCategory(e1:GetCategory()|CATEGORY_POSITION)
	--Atk & Def Up
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_EQUIP)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetCondition(aux.IsUnionState)
	e1:SetValue(300)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EFFECT_UPDATE_DEFENSE)
	c:RegisterEffect(e2)
end
--Union
cm.cost=RD.CostSendDeckTopToGrave(1)
function cm.operation(e,tp,eg,ep,ev,re,r,rp,tc)
	if RD.IsCanChangePosition(tc,e,tp,REASON_EFFECT)
		and Duel.SelectEffectYesNo(tp,tc,aux.Stringid(m,1)) then
		Duel.BreakEffect()
		RD.ChangePosition(tc,e,tp,REASON_EFFECT)
	end
end