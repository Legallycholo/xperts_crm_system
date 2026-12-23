-- The app is for one company. Nobody can create another one; new people join by invitation or join code.
drop policy companies_insert on public.companies;
revoke insert on public.companies from authenticated;
revoke insert (id, name, currency, timezone, created_by) on public.companies from authenticated;

-- A deal without a contact had nothing tying it to its company, so it could outlive it.
delete from public.deals d where not exists (select 1 from public.companies c where c.id = d.company_id);
alter table public.deals add constraint deals_company_id_fkey foreign key (company_id) references public.companies (id) on delete cascade;
