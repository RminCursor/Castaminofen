import type {Metadata} from 'next';import {ListenerDashboard} from '@/components/listener-dashboard';import {catalogGet} from '@/lib/catalog';
export const metadata:Metadata={title:'Listener dashboard | Castaminofen'};
export default async function DashboardPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;const setting=await catalogGet<{enabled:boolean}>('/catalog/ui/dashboard-hero',{enabled:true},0);return <ListenerDashboard locale={locale as 'en'|'fa'} dashboardHeroEnabled={setting.enabled}/>;}
