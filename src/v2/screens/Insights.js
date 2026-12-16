// Insights, laid out like the old app's Insights page: the AI
// recommendations at the top, then flags and a next-month forecast for tea
// and for rentals. Plan ahead, Do better and Wage what-if (from the new app) are tabs here.
import React, { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Page, Card, Tabs, Muted, go } from '../ui/kit';
import { inr } from '../core/util';
import { teaFlags, rentalFlags } from '../core/flags';
import { FlagList, Forecast } from '../ui/Summary';
import { AiSummary, Plan, Better, WageWhatIfTab } from './Reports';

const TABS = [['insights', 'Insights'], ['plan', 'Plan ahead'], ['better', 'Do better'], ['whatif', 'Wage what-if']];

export default function Insights({ tab }) {
  const { can } = useData();
  const shown = TABS.some(([k]) => k === tab) ? tab : 'insights';
  if (!can.money) return <Page title="Insights"><Card><Muted>Insights are not available for your access level.</Muted></Card></Page>;
  return (
    <Page title="Insights" kicker="Workspace" sub="Flags and forecasts worked out from your own records. They update by themselves as you log more.">
      <Tabs tabs={TABS} value={shown} onChange={(t) => go(t === 'insights' ? '/insights' : '/insights/' + t)} />
      {shown === 'insights' && <Main />}
      {shown === 'plan' && <Plan />}
      {shown === 'better' && <Better />}
      {shown === 'whatif' && <WageWhatIfTab />}
    </Page>
  );
}

function Main() {
  const { books } = useData();
  const tea = useMemo(() => teaFlags(books), [books]);
  const rent = useMemo(() => rentalFlags(books), [books]);
  const kg = tea.kgForecast;
  const net = rent.netForecast;
  const none = (what) => `Not enough monthly history yet to forecast ${what} (at least 3 full months are needed).`;
  return (
    <>
      <AiSummary />
      <Card title="🌿 Tea Plantation">
        {kg ? <Forecast label="Harvest" value={`${Math.round(kg.next).toLocaleString('en-IN')} kg`} up={kg.slope >= 0} /> : <Muted>{none('the harvest')}</Muted>}
        <FlagList flags={tea.flags} />
      </Card>
      <Card title="🏠 Rental Homes">
        {net ? <Forecast label="Net rental income" value={inr(Math.round(net.next))} up={net.slope >= 0} /> : <Muted>{none('rental income')}</Muted>}
        <FlagList flags={rent.flags} />
      </Card>
      {tea.flags.length + rent.flags.length === 0 && <Muted>Everything looks steady across both businesses right now.</Muted>}
    </>
  );
}
