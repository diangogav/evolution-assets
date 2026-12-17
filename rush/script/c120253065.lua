local cm,m=GetID()
cm.name="救惺望御"
function cm.initial_effect(c)
	--Activate
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_CONTROL)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_DRAW)
	e1:SetProperty(EFFECT_FLAG_DAMAGE_STEP)
	e1:SetCost(cm.cost)
	e1:SetTarget(cm.target)
	e1:SetOperation(cm.activate)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EVENT_SUMMON_SUCCESS)
	e2:SetCondition(cm.condition2)
	c:RegisterEffect(e2)
	local e3=e2:Clone()
	e3:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e3)
	--Condition
	e1:SetCondition(cm.condition1)
end
--Activate
function cm.confilter(c,tp)
	return c:GetSummonPlayer()==tp
end
function cm.ntrfilter(c)
	return c:IsFaceup() and c:GetBaseAttack()==3000 and c:IsType(TYPE_FUSION)
		and c:IsLevelAbove(9) and c:IsRace(RACE_MAGICALKNIGHT) and c:IsControlerCanBeChanged()
end
function cm.condition1(e,tp,eg,ep,ev,re,r,rp)
	return Duel.GetTurnPlayer()==1-tp and ep~=tp
end
function cm.condition2(e,tp,eg,ep,ev,re,r,rp)
	return Duel.GetTurnPlayer()==1-tp and eg:IsExists(cm.confilter,1,nil,1-tp)
end
cm.cost=RD.CostSendMZoneToGrave(Card.IsAbleToGraveAsCost,1,1,false)
function cm.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return RD.IsPlayerCanAttackXTimes(tp,2) end
end
function cm.activate(e,tp,eg,ep,ev,re,r,rp)
	RD.CreateLimitAttackCountEffect(e,aux.Stringid(m,1),1,tp,0,1,RESET_PHASE+PHASE_END)
	RD.CanSelectAndDoAction(aux.Stringid(m,2),HINTMSG_CONTROL,cm.ntrfilter,tp,0,LOCATION_MZONE,1,1,nil,function(g)
		Duel.GetControl(g,tp)
	end)
end
function cm.atkcost(e,c,tp)
	return Duel.GetFlagEffect(tp,20253065)==0
end
function cm.atkop(e,tp,eg,ep,ev,re,r,rp)
	Duel.RegisterFlagEffect(tp,20253065,RESET_PHASE+PHASE_END,0,1)
end