import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Banknote,
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Snowflake,
  UserRound,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { hasSupabaseConfig, supabase } from "./lib/supabase";

const money = new Intl.NumberFormat("en-AE", {
  style: "currency",
  currency: "AED",
  maximumFractionDigits: 0,
});

const todayIso = () => new Date().toISOString().slice(0, 16);

const seed = {
  shops: [
    { id: "shop-1", name: "Al Nujha Electronics Repairs", address: "Marfa, Abu Dhabi, UAE", phone: "+971 50 100 2001" },
  ],
  profiles: [
    { id: "admin-1", name: "Admin", email: "masudctg00@gmail.com", phone: "+971 50 000 1111", role: "ADMIN", shop_id: "shop-1" },
    { id: "emp-1", name: "Rahim Technician", email: "employee@demo.com", phone: "+971 55 222 3333", role: "EMPLOYEE", shop_id: "shop-1" },
  ],
  customers: [
    { id: "cust-1", name: "Ahmed Khan", phone: "+971 56 111 2222", address: "Marfa, Abu Dhabi" },
    { id: "cust-2", name: "Fatima Ali", phone: "+971 52 333 4444", address: "Abu Dhabi, UAE" },
  ],
  jobs: [
    {
      id: "job-1",
      customer_id: "cust-1",
      employee_id: "emp-1",
      shop_id: "shop-1",
      service_type: "SERVICING",
      status: "COMPLETED",
      repair_location: "CUSTOMER_HOUSE",
      total_amount: 250,
      paid_amount: 250,
      due_amount: 0,
      payment_method: "CASH",
      payment_status: "PAID",
      notes: "Split AC deep clean and filter wash.",
      service_date: new Date().toISOString(),
    },
    {
      id: "job-2",
      customer_id: "cust-2",
      employee_id: "emp-1",
      shop_id: "shop-1",
      service_type: "GAS_REFILL",
      status: "COMPLETED",
      repair_location: "CUSTOMER_HOUSE",
      total_amount: 420,
      paid_amount: 300,
      due_amount: 120,
      payment_method: "MOBILE_BANKING",
      payment_status: "PARTIAL",
      notes: "Customer will clear remaining amount next visit.",
      service_date: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
};

function getLocalStore() {
  const saved = localStorage.getItem("ac-demo-store");
  if (saved) return JSON.parse(saved);
  localStorage.setItem("ac-demo-store", JSON.stringify(seed));
  return structuredClone(seed);
}

function saveLocalStore(store) {
  localStorage.setItem("ac-demo-store", JSON.stringify(store));
}

async function getCurrentUser() {
  if (!hasSupabaseConfig) {
    return JSON.parse(localStorage.getItem("ac-demo-user") || "null");
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*, shops(*)")
    .eq("id", data.user.id)
    .single();

  return profile ? { ...profile, email: data.user.email } : null;
}

async function signIn(email, password) {
  if (!hasSupabaseConfig) {
    const store = getLocalStore();
    const user = store.profiles.find((item) => item.email.toLowerCase() === email.toLowerCase());
    if (!user || password.length < 4) throw new Error("Use admin@demo.com or employee@demo.com with any 4+ character password.");
    localStorage.setItem("ac-demo-user", JSON.stringify(user));
    return user;
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return getCurrentUser();
}

async function signOut() {
  if (hasSupabaseConfig) await supabase.auth.signOut();
  localStorage.removeItem("ac-demo-user");
}

async function loadStore(user) {
  if (!hasSupabaseConfig) {
    const store = getLocalStore();
    return attachRelations(filterForRole(store, user));
  }

  const [shops, profiles, customers, jobs] = await Promise.all([
    supabase.from("shops").select("*").order("name"),
    supabase.from("profiles").select("*").order("name"),
    supabase.from("customers").select("*").order("name"),
    supabase.from("jobs").select("*").order("service_date", { ascending: false }),
  ]);

  for (const result of [shops, profiles, customers, jobs]) {
    if (result.error) throw result.error;
  }

  return attachRelations({
    shops: shops.data,
    profiles: profiles.data,
    customers: customers.data,
    jobs: jobs.data,
  });
}

function filterForRole(store, user) {
  if (user?.role === "ADMIN") return store;
  return {
    ...store,
    jobs: store.jobs.filter((job) => job.employee_id === user?.id),
  };
}

function attachRelations(store) {
  const customers = Object.fromEntries(store.customers.map((item) => [item.id, item]));
  const profiles = Object.fromEntries(store.profiles.map((item) => [item.id, item]));
  const shops = Object.fromEntries(store.shops.map((item) => [item.id, item]));
  return {
    ...store,
    jobs: store.jobs.map((job) => ({
      ...job,
      customer: customers[job.customer_id],
      employee: profiles[job.employee_id],
      shop: shops[job.shop_id],
    })),
  };
}

async function saveJob(form, user) {
  const total = Number(form.total_amount || 0);
  const paid = Number(form.paid_amount || 0);
  const due = Math.max(total - paid, 0);
  const paymentStatus = due <= 0 ? "PAID" : paid > 0 ? "PARTIAL" : "DUE";

  if (!hasSupabaseConfig) {
    const store = getLocalStore();
    let customer = store.customers.find((item) => item.phone === form.customer_phone);
    if (!customer) {
      customer = {
        id: crypto.randomUUID(),
        name: form.customer_name,
        phone: form.customer_phone,
        address: form.customer_address,
      };
      store.customers.push(customer);
    } else {
      customer = { ...customer, name: form.customer_name, address: form.customer_address };
      store.customers = store.customers.map((item) => (item.id === customer.id ? customer : item));
    }

    const job = {
      id: crypto.randomUUID(),
      customer_id: customer.id,
      employee_id: user.id,
      shop_id: user.shop_id,
      service_type: form.service_type,
      status: form.status,
      repair_location: form.repair_location,
      total_amount: total,
      paid_amount: paid,
      due_amount: due,
      payment_method: form.payment_method,
      payment_status: paymentStatus,
      notes: form.notes,
      service_date: new Date(form.service_date).toISOString(),
    };
    store.jobs.unshift(job);
    saveLocalStore(store);
    return job;
  }

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .upsert(
      {
        name: form.customer_name,
        phone: form.customer_phone,
        address: form.customer_address,
      },
      { onConflict: "phone" },
    )
    .select()
    .single();

  if (customerError) throw customerError;

  const { error } = await supabase.from("jobs").insert({
    customer_id: customer.id,
    employee_id: user.id,
    shop_id: user.shop_id,
    service_type: form.service_type,
    status: form.status,
    repair_location: form.repair_location,
    total_amount: total,
    paid_amount: paid,
    payment_method: form.payment_method,
    payment_status: paymentStatus,
    notes: form.notes,
    service_date: new Date(form.service_date).toISOString(),
  });

  if (error) throw error;
}

async function createShop(form) {
  if (!hasSupabaseConfig) {
    const store = getLocalStore();
    store.shops.push({ id: crypto.randomUUID(), ...form });
    saveLocalStore(store);
    return;
  }
  const { error } = await supabase.from("shops").insert(form);
  if (error) throw error;
}

async function createEmployee(form) {
  if (!hasSupabaseConfig) {
    const store = getLocalStore();
    store.profiles.push({
      id: crypto.randomUUID(),
      name: form.name,
      email: form.email,
      phone: form.phone,
      shop_id: form.shop_id,
      role: "EMPLOYEE",
    });
    saveLocalStore(store);
    return;
  }

  const { error } = await supabase.functions.invoke("create-employee", {
    body: {
    name: form.name,
    email: form.email,
    phone: form.phone,
      password: form.password,
    shop_id: form.shop_id,
    },
  });

  if (error) throw error;
}

function App() {
  return (
    <BrowserRouter>
      <AuthShell />
    </BrowserRouter>
  );
}

function AuthShell() {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    getCurrentUser().then(setUser);
  }, []);

  if (user === undefined) return <LoadingScreen />;

  return (
    <Routes>
      <Route path="/login" element={<Login onLogin={setUser} />} />
      <Route
        path="/*"
        element={user ? <AppLayout user={user} onLogout={() => setUser(null)} /> : <Navigate to="/login" replace />}
      />
    </Routes>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await signIn(email, password);
      onLogin(user);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-8 text-slate-900 md:grid md:place-items-center">
      <section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm md:grid-cols-[1.1fr_0.9fr]">
        <div className="bg-[#0d9488] p-8 text-white md:p-10">
          <div className="mb-10 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded bg-white/15">
              <Snowflake size={24} />
            </span>
            <div>
              <p className="text-lg font-semibold">Al Nujha Electronics Repairs</p>
              <p className="text-sm text-teal-50">AC repair management</p>
            </div>
          </div>
          <h1 className="max-w-md text-3xl font-bold leading-tight md:text-5xl">
            One simple dashboard for every branch, job, payment, and due.
          </h1>
          <div className="mt-8 grid gap-3 text-sm text-teal-50">
            <p>Admin sees the full business. Employees see only their own records.</p>
            <p>Built for mobile entry at customer homes and quick reports at the shop.</p>
          </div>
        </div>

        <form onSubmit={submit} className="p-6 md:p-10">
          <div className="mb-6">
            <h2 className="text-2xl font-bold">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500">
              {hasSupabaseConfig ? "Using Supabase production auth." : "Demo mode until Supabase keys are added."}
            </p>
          </div>

          {error && <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

          <label className="mb-4 block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <input className="mt-1 w-full rounded border border-slate-300 px-3 py-3 outline-none focus:border-teal-600" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>

          <label className="mb-5 block">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <input className="mt-1 w-full rounded border border-slate-300 px-3 py-3 outline-none focus:border-teal-600" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>

          <button className="w-full rounded bg-[#0d9488] px-4 py-3 font-semibold text-white hover:bg-[#0f766e]" disabled={busy}>
            {busy ? "Signing in..." : "Login"}
          </button>

          {!hasSupabaseConfig && (
            <div className="mt-5 rounded bg-slate-50 p-3 text-sm text-slate-600">
              Demo admin: admin@demo.com<br />
              Demo employee: employee@demo.com<br />
              Password: any 4+ characters
            </div>
          )}
        </form>
      </section>
    </main>
  );
}

function AppLayout({ user, onLogout }) {
  const [store, setStore] = useState(null);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const refresh = useCallback(async () => {
    try {
      setStore(await loadStore(user));
    } catch (err) {
      setError(err.message);
    }
  }, [user]);

  useEffect(() => {
    // Initial app data load after the authenticated profile is known.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  async function logout() {
    await signOut();
    onLogout();
  }

  const nav = [
    { to: "/dashboard", label: "Dashboard", icon: BarChart3 },
    { to: "/jobs/new", label: "Add Job", icon: Plus },
    { to: "/jobs", label: user.role === "ADMIN" ? "Work Entries" : "My Records", icon: ClipboardList },
    { to: "/customers", label: "Customers", icon: UsersRound },
    { to: "/reports", label: "Reports", icon: CalendarDays },
    ...(user.role === "ADMIN"
      ? [
          { to: "/shops", label: "Shops", icon: Building2 },
          { to: "/employees", label: "Employees", icon: UserRound },
        ]
      : []),
  ];

  if (!store) return <LoadingScreen />;

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900 lg:grid lg:grid-cols-[260px_1fr]">
      <aside className={clsx("fixed inset-y-0 left-0 z-40 w-72 border-r border-slate-200 bg-white p-4 transition lg:static lg:w-auto", menuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0")}>
        <div className="mb-7 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-3" onClick={() => setMenuOpen(false)}>
            <span className="grid h-10 w-10 place-items-center rounded bg-teal-600 text-white">
              <Snowflake size={22} />
            </span>
            <div>
              <p className="font-bold">Al Nujha</p>
              <p className="text-xs text-slate-500">Abu Dhabi service desk</p>
            </div>
          </Link>
          <button className="lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={22} />
          </button>
        </div>

        <nav className="space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className={clsx("flex items-center gap-3 rounded px-3 py-2.5 text-sm font-medium", active ? "bg-teal-50 text-teal-700" : "text-slate-600 hover:bg-slate-100")}>
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="absolute bottom-4 left-4 right-4 rounded border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded bg-white text-teal-700">
              <ShieldCheck size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-slate-500">{user.role}</p>
            </div>
          </div>
          <button onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100">
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      {menuOpen && <button className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}

      <main className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-6">
          <button className="rounded border border-slate-200 p-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div>
            <p className="text-sm text-slate-500">Al Nujha Electronics Repairs</p>
            <p className="font-semibold">{user.role === "ADMIN" ? "Central dashboard" : "Employee workspace"}</p>
          </div>
          <Link to="/jobs/new" className="inline-flex items-center gap-2 rounded bg-teal-600 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-700">
            <Plus size={16} />
            Job
          </Link>
        </header>

        {error && <div className="m-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard store={store} />} />
          <Route path="/jobs" element={<Jobs store={store} user={user} />} />
          <Route path="/jobs/new" element={<JobForm user={user} onSaved={refresh} />} />
          <Route path="/customers" element={<Customers store={store} />} />
          <Route path="/reports" element={<Reports store={store} />} />
          <Route path="/shops" element={user.role === "ADMIN" ? <Shops store={store} onSaved={refresh} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/employees" element={user.role === "ADMIN" ? <Employees store={store} onSaved={refresh} /> : <Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Dashboard({ store }) {
  const stats = useMemo(() => summarize(store.jobs), [store.jobs]);
  const shopStats = groupMoney(store.jobs, "shop");
  const employeeStats = groupMoney(store.jobs, "employee");

  return (
    <Page title="Dashboard" subtitle="Live overview of work, collections, and pending dues.">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ClipboardList} label="Total jobs" value={stats.totalJobs} />
        <StatCard icon={Snowflake} label="Completed jobs" value={stats.completedJobs} />
        <StatCard icon={Banknote} label="Total income" value={money.format(stats.income)} />
        <StatCard icon={WalletCards} label="Pending due" value={money.format(stats.due)} tone="warn" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Panel title="Shop-wise earnings">
          <SimpleList rows={shopStats} />
        </Panel>
        <Panel title="Employee performance">
          <SimpleList rows={employeeStats} />
        </Panel>
      </div>

      <Panel title="Recent work entries" className="mt-6">
        <JobTable jobs={store.jobs.slice(0, 8)} />
      </Panel>
    </Page>
  );
}

function Jobs({ store }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [date, setDate] = useState("");

  const jobs = store.jobs.filter((job) => {
    const text = `${job.customer?.name} ${job.customer?.phone} ${job.employee?.name} ${job.shop?.name}`.toLowerCase();
    const matchesQuery = text.includes(query.toLowerCase());
    const matchesStatus = !status || job.payment_status === status;
    const matchesDate = !date || job.service_date?.slice(0, 10) === date;
    return matchesQuery && matchesStatus && matchesDate;
  });

  return (
    <Page title="Work Entries" subtitle="Search customer records, payments, dues, employees, and branches.">
      <Filters query={query} setQuery={setQuery} status={status} setStatus={setStatus} date={date} setDate={setDate} />
      <Panel title={`${jobs.length} records`} className="mt-4">
        <JobTable jobs={jobs} />
      </Panel>
    </Page>
  );
}

function JobForm({ user, onSaved }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_address: "",
    service_type: "REPAIR",
    status: "COMPLETED",
    repair_location: "CUSTOMER_HOUSE",
    total_amount: "",
    paid_amount: "",
    payment_method: "CASH",
    notes: "",
    service_date: todayIso(),
  });

  const due = Math.max(Number(form.total_amount || 0) - Number(form.paid_amount || 0), 0);

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveJob(form, user);
      await onSaved();
      navigate("/jobs");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Add Work Entry" subtitle="Designed for quick phone entry after a repair or service call.">
      <form onSubmit={submit} className="grid max-w-5xl gap-4 lg:grid-cols-2">
        {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700 lg:col-span-2">{error}</div>}
        <Input label="Customer name" value={form.customer_name} onChange={(value) => setField("customer_name", value)} required />
        <Input label="Customer phone" value={form.customer_phone} onChange={(value) => setField("customer_phone", value)} required />
        <Input label="Customer address/location" value={form.customer_address} onChange={(value) => setField("customer_address", value)} className="lg:col-span-2" />
        <Select label="Service type" value={form.service_type} onChange={(value) => setField("service_type", value)} options={["REPAIR", "SERVICING", "GAS_REFILL", "INSTALLATION", "CLEANING", "OTHER"]} />
        <Select label="Work status" value={form.status} onChange={(value) => setField("status", value)} options={["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]} />
        <Select label="Repair location" value={form.repair_location} onChange={(value) => setField("repair_location", value)} options={["CUSTOMER_HOUSE", "SHOP"]} />
        <Select label="Payment method" value={form.payment_method} onChange={(value) => setField("payment_method", value)} options={["CASH", "CARD", "BANK_TRANSFER", "MOBILE_BANKING", "OTHER"]} />
        <Input label="Total bill amount" type="number" value={form.total_amount} onChange={(value) => setField("total_amount", value)} required />
        <Input label="Amount paid" type="number" value={form.paid_amount} onChange={(value) => setField("paid_amount", value)} required />
        <div className="rounded border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Remaining due</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{money.format(due)}</p>
        </div>
        <Input label="Date and time" type="datetime-local" value={form.service_date} onChange={(value) => setField("service_date", value)} required />
        <label className="block lg:col-span-2">
          <span className="text-sm font-medium text-slate-700">Notes/details</span>
          <textarea className="mt-1 min-h-28 w-full rounded border border-slate-300 bg-white px-3 py-3 outline-none focus:border-teal-600" value={form.notes} onChange={(event) => setField("notes", event.target.value)} />
        </label>
        <button className="rounded bg-teal-600 px-4 py-3 font-semibold text-white hover:bg-teal-700 lg:col-span-2" disabled={busy}>
          {busy ? "Saving..." : "Save Work Entry"}
        </button>
      </form>
    </Page>
  );
}

function Customers({ store }) {
  return (
    <Page title="Customers" subtitle="Customer history and previous repair/service records.">
      <div className="grid gap-4 lg:grid-cols-2">
        {store.customers.map((customer) => {
          const jobs = store.jobs.filter((job) => job.customer_id === customer.id);
          const totalDue = jobs.reduce((sum, job) => sum + Number(job.due_amount || 0), 0);
          return (
            <div key={customer.id} className="rounded border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold">{customer.name}</h3>
                  <p className="text-sm text-slate-500">{customer.phone}</p>
                  <p className="mt-1 text-sm text-slate-600">{customer.address}</p>
                </div>
                <Badge tone={totalDue > 0 ? "warn" : "good"}>{money.format(totalDue)} due</Badge>
              </div>
              <div className="mt-4 space-y-2">
                {jobs.map((job) => (
                  <div key={job.id} className="rounded bg-slate-50 p-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">{label(job.service_type)}</span>
                      <span>{new Date(job.service_date).toLocaleDateString()}</span>
                    </div>
                    <p className="text-slate-500">{job.notes || "No notes"}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Page>
  );
}

function Reports({ store }) {
  const daily = byPeriod(store.jobs, "day");
  const weekly = byPeriod(store.jobs, "week");
  const monthly = byPeriod(store.jobs, "month");

  return (
    <Page title="Reports" subtitle="Daily, weekly, monthly, shop-wise, and employee-wise summaries.">
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Daily earnings">
          <SimpleList rows={daily} />
        </Panel>
        <Panel title="Weekly earnings">
          <SimpleList rows={weekly} />
        </Panel>
        <Panel title="Monthly earnings">
          <SimpleList rows={monthly} />
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Shop-wise report">
          <SimpleList rows={groupMoney(store.jobs, "shop")} />
        </Panel>
        <Panel title="Employee-wise report">
          <SimpleList rows={groupMoney(store.jobs, "employee")} />
        </Panel>
      </div>
    </Page>
  );
}

function Shops({ store, onSaved }) {
  const [form, setForm] = useState({ name: "", address: "", phone: "" });
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    try {
      await createShop(form);
      setForm({ name: "", address: "", phone: "" });
      await onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Page title="Shops" subtitle="Manage branches and service points.">
      <form onSubmit={submit} className="mb-5 grid gap-3 rounded border border-slate-200 bg-white p-4 md:grid-cols-4">
        {error && <div className="text-sm text-red-700 md:col-span-4">{error}</div>}
        <Input label="Shop name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
        <Input label="Address" value={form.address} onChange={(value) => setForm({ ...form, address: value })} />
        <Input label="Phone" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
        <button className="self-end rounded bg-teal-600 px-4 py-3 font-semibold text-white">Add Shop</button>
      </form>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {store.shops.map((shop) => (
          <div key={shop.id} className="rounded border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{shop.name}</h3>
            <p className="mt-1 text-sm text-slate-500">{shop.address}</p>
            <p className="mt-2 text-sm font-medium">{shop.phone}</p>
          </div>
        ))}
      </div>
    </Page>
  );
}

function Employees({ store, onSaved }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", shop_id: store.shops[0]?.id || "" });
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    try {
      await createEmployee(form);
      setForm({ name: "", email: "", phone: "", password: "", shop_id: store.shops[0]?.id || "" });
      await onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Page title="Employees" subtitle="Assign each employee to one branch.">
      {hasSupabaseConfig && (
        <div className="mb-4 rounded border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          Admin can create employee logins here. The employee can use the email and password immediately after creation.
        </div>
      )}
      <form onSubmit={submit} className="mb-5 grid gap-3 rounded border border-slate-200 bg-white p-4 md:grid-cols-5">
        {error && <div className="text-sm text-red-700 md:col-span-5">{error}</div>}
        <Input label="Name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
        <Input label="Email" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} required />
        <Input label="Phone" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
        <Input label="Password" type="password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} required minLength={6} />
        <Select label="Shop" value={form.shop_id} onChange={(value) => setForm({ ...form, shop_id: value })} options={store.shops.map((shop) => ({ value: shop.id, label: shop.name }))} />
        <button className="self-end rounded bg-teal-600 px-4 py-3 font-semibold text-white">Add Employee</button>
      </form>
      <div className="rounded border border-slate-200 bg-white">
        {store.profiles.map((employee) => (
          <div key={employee.id} className="grid gap-2 border-b border-slate-100 p-4 text-sm last:border-b-0 md:grid-cols-4">
            <strong>{employee.name}</strong>
            <span>{employee.email}</span>
            <span>{employee.phone}</span>
            <Badge>{employee.role}</Badge>
          </div>
        ))}
      </div>
    </Page>
  );
}

function Page({ title, subtitle, children }) {
  return (
    <section className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function Panel({ title, children, className }) {
  return (
    <section className={clsx("rounded border border-slate-200 bg-white p-4 shadow-sm", className)}>
      <h2 className="mb-4 font-bold">{title}</h2>
      {children}
    </section>
  );
}

function StatCard({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <span className={clsx("grid h-10 w-10 place-items-center rounded", tone === "warn" ? "bg-amber-50 text-amber-700" : "bg-teal-50 text-teal-700")}>
          <Icon size={20} />
        </span>
      </div>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}

function JobTable({ jobs }) {
  if (!jobs.length) return <Empty text="No work entries found." />;

  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[880px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-3 pr-4">Customer</th>
            <th className="py-3 pr-4">Service</th>
            <th className="py-3 pr-4">Employee</th>
            <th className="py-3 pr-4">Shop</th>
            <th className="py-3 pr-4">Bill</th>
            <th className="py-3 pr-4">Paid</th>
            <th className="py-3 pr-4">Due</th>
            <th className="py-3 pr-4">Status</th>
            <th className="py-3 pr-4">Date</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id} className="border-b border-slate-100 last:border-0">
              <td className="py-3 pr-4">
                <p className="font-semibold">{job.customer?.name}</p>
                <p className="text-xs text-slate-500">{job.customer?.phone}</p>
              </td>
              <td className="py-3 pr-4">{label(job.service_type)}</td>
              <td className="py-3 pr-4">{job.employee?.name}</td>
              <td className="py-3 pr-4">{job.shop?.name}</td>
              <td className="py-3 pr-4">{money.format(Number(job.total_amount || 0))}</td>
              <td className="py-3 pr-4">{money.format(Number(job.paid_amount || 0))}</td>
              <td className="py-3 pr-4">{money.format(Number(job.due_amount || 0))}</td>
              <td className="py-3 pr-4"><Badge tone={job.payment_status === "PAID" ? "good" : "warn"}>{label(job.payment_status)}</Badge></td>
              <td className="py-3 pr-4">{new Date(job.service_date).toLocaleDateString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Filters({ query, setQuery, status, setStatus, date, setDate }) {
  return (
    <div className="grid gap-3 rounded border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_180px]">
      <label className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input className="w-full rounded border border-slate-300 py-3 pl-10 pr-3 outline-none focus:border-teal-600" placeholder="Search customer, employee, shop, phone" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <select className="rounded border border-slate-300 px-3 py-3 outline-none focus:border-teal-600" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All payments</option>
        <option value="PAID">Paid</option>
        <option value="PARTIAL">Partial</option>
        <option value="DUE">Due</option>
      </select>
      <input className="rounded border border-slate-300 px-3 py-3 outline-none focus:border-teal-600" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
    </div>
  );
}

function Input({ label, value, onChange, className, ...props }) {
  return (
    <label className={clsx("block", className)}>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-3 outline-none focus:border-teal-600" value={value} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  );
}

function Select({ label: fieldLabel, value, onChange, options }) {
  const normalized = options.map((option) => (typeof option === "string" ? { value: option, label: label(option) } : option));
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{fieldLabel}</span>
      <select className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-3 outline-none focus:border-teal-600" value={value} onChange={(event) => onChange(event.target.value)}>
        {normalized.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function Badge({ children, tone = "neutral" }) {
  return (
    <span className={clsx("inline-flex w-fit rounded px-2 py-1 text-xs font-semibold", tone === "good" && "bg-emerald-50 text-emerald-700", tone === "warn" && "bg-amber-50 text-amber-700", tone === "neutral" && "bg-slate-100 text-slate-700")}>
      {children}
    </span>
  );
}

function SimpleList({ rows }) {
  if (!rows.length) return <Empty text="No data yet." />;
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label} className="flex items-center justify-between gap-3 rounded bg-slate-50 p-3">
          <div>
            <p className="font-semibold">{row.label}</p>
            <p className="text-xs text-slate-500">{row.jobs} jobs</p>
          </div>
          <div className="text-right">
            <p className="font-bold">{money.format(row.paid)}</p>
            <p className="text-xs text-amber-700">{money.format(row.due)} due</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ text }) {
  return <div className="rounded border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</div>;
}

function LoadingScreen() {
  return <div className="grid min-h-screen place-items-center bg-[#f5f7fb] text-slate-500">Loading...</div>;
}

function summarize(jobs) {
  return {
    totalJobs: jobs.length,
    completedJobs: jobs.filter((job) => job.status === "COMPLETED").length,
    income: jobs.reduce((sum, job) => sum + Number(job.paid_amount || 0), 0),
    due: jobs.reduce((sum, job) => sum + Number(job.due_amount || 0), 0),
  };
}

function groupMoney(jobs, key) {
  const map = new Map();
  for (const job of jobs) {
    const labelValue = job[key]?.name || "Unassigned";
    const current = map.get(labelValue) || { label: labelValue, paid: 0, due: 0, jobs: 0 };
    current.paid += Number(job.paid_amount || 0);
    current.due += Number(job.due_amount || 0);
    current.jobs += 1;
    map.set(labelValue, current);
  }
  return [...map.values()].sort((a, b) => b.paid - a.paid);
}

function byPeriod(jobs, period) {
  const map = new Map();
  for (const job of jobs) {
    const date = new Date(job.service_date);
    const labelValue =
      period === "day"
        ? date.toLocaleDateString()
        : period === "week"
          ? `Week ${getWeekNumber(date)}, ${date.getFullYear()}`
          : date.toLocaleString("default", { month: "long", year: "numeric" });
    const current = map.get(labelValue) || { label: labelValue, paid: 0, due: 0, jobs: 0 };
    current.paid += Number(job.paid_amount || 0);
    current.due += Number(job.due_amount || 0);
    current.jobs += 1;
    map.set(labelValue, current);
  }
  return [...map.values()];
}

function getWeekNumber(date) {
  const firstDay = new Date(date.getFullYear(), 0, 1);
  return Math.ceil(((date - firstDay) / 86400000 + firstDay.getDay() + 1) / 7);
}

function label(value) {
  return String(value || "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

export default App;
