local cm,m=GetID()
cm.name="解放吟歌－班卓琴灵"
function cm.initial_effect(c)
	--Union
	local e1=RD.RegisterUnionEffect(c,cm.filter,nil,nil,cm.operation)
	e1:SetCategory(e1:GetCategory()|CATEGORY_SPECIAL_SUMMON)
	--Atk & Def Up
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_EQUIP)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetCondition(aux.IsUnionState)
	e1:SetValue(600)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EFFECT_UPDATE_DEFENSE)
	c:RegisterEffect(e2)
end
--Union
function cm.filter(c)
	return c:IsAttribute(ATTRIBUTE_WIND) and c:IsRace(RACE_PSYCHO)
end
function cm.spfilter(c,e,tp)
	return c:IsType(TYPE_EFFECT) and c:IsLevel(7) and c:IsAttribute(ATTRIBUTE_WIND)
		and c:IsRace(RACE_PSYCHO) and RD.IsCanBeSpecialSummoned(c,e,tp,POS_FACEUP)
end
function cm.operation(e,tp,eg,ep,ev,re,r,rp,tc)
	RD.CanSelectAndSpecialSummon(aux.Stringid(m,1),cm.spfilter,tp,LOCATION_HAND,0,1,1,nil,e,POS_FACEUP,true)
end