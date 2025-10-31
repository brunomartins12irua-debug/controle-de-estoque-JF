import React, { useEffect, useState, useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

// Controle de Rolos — com gráfico de barras (quantidade por cor) e filtros por fornecedor/localização
// - Campos: localização, fornecedor, quantidade_total, quantidade_por_cor, restante, notes, createdAt
// - Export CSV atualizado para incluir data de registro
// - Gráfico de barras interativo com filtros por fornecedor e localização

export default function FabricRollsApp() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("fabric_user")) || null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [rolls, setRolls] = useState(() => JSON.parse(localStorage.getItem("fabric_rolls")) || sampleData());
  const [transactions, setTransactions] = useState(() => JSON.parse(localStorage.getItem("fabric_tx")) || []);

  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showCut, setShowCut] = useState(null);

  // Filters for the chart
  const [filterSupplier, setFilterSupplier] = useState("");
  const [filterLocation, setFilterLocation] = useState("");

  useEffect(() => localStorage.setItem("fabric_rolls", JSON.stringify(rolls)), [rolls]);
  useEffect(() => localStorage.setItem("fabric_tx", JSON.stringify(transactions)), [transactions]);
  useEffect(() => localStorage.setItem("fabric_user", JSON.stringify(user)), [user]);

  function handleLogin(e) {
    e.preventDefault();
    setUser({ name: username });
    setUsername(""); setPassword("");
  }
  function logout() { setUser(null); }

  function addRoll(data) {
    const id = Date.now().toString();
    const createdAt = new Date().toISOString();
    const roll = { id, ...data, restante: Number(data.quantidade_total), createdAt };
    setRolls(r => [roll, ...r]);
    pushTx({ type: 'entrada', rollId: id, when: createdAt, note: 'Entrada de rolos', qty: Number(data.quantidade_total) });
  }

  function updateRoll(id, patch) {
    setRolls(r => r.map(x => x.id === id ? { ...x, ...patch } : x));
  }

  function deleteRoll(id) {
    setRolls(r => r.filter(x => x.id !== id));
    pushTx({ type: 'delete', rollId: id, when: new Date().toISOString(), note: 'Rolo removido' });
  }

  function registerCut(rollId, { cutNumber, clientName, quantidade_cortada }) {
    const qtd = Number(quantidade_cortada);
    setRolls(r => r.map(x => {
      if (x.id !== rollId) return x;
      const restante = x.restante - qtd;
      return { ...x, restante: restante < 0 ? 0 : restante };
    }));
    pushTx({ type: 'corte', rollId, when: new Date().toISOString(), note: `Corte #${cutNumber} p/${clientName}`, qty: qtd, cutNumber, clientName });
  }

  function pushTx(tx) {
    setTransactions(t => [{ id: Date.now().toString(), ...tx }, ...t]);
  }

  // CSV export — agora inclui createdAt e usa os novos campos
  function exportCSV() {
    const header = ['id','location','supplier','quantidade_total','quantidade_por_cor','restante','notes','createdAt'];
    const rows = rolls.map(r => [r.id, r.location, r.supplier||'', r.quantidade_total, r.quantidade_por_cor, r.restante, r.notes||'', r.createdAt || '']);
    const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'rolls_export.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  // quick search
  const filtered = rolls.filter(r => {
    if (!query) return true;
    const q = query.toLowerCase();
    return [r.location, r.supplier, r.notes, r.id].some(f => (f||'').toString().toLowerCase().includes(q));
  });

  // Prepare data for chart: parse quantidade_por_cor like "3 azul, 2 branco" into counts
  const chartData = useMemo(() => {
    const counts = {};
    rolls.forEach(r => {
      if (filterSupplier && r.supplier !== filterSupplier) return;
      if (filterLocation && r.location !== filterLocation) return;
      const parts = (r.quantidade_por_cor || '').split(',').map(p => p.trim()).filter(Boolean);
      parts.forEach(p => {
        // try to extract number and color
        const m = p.match(/^(\d+)\s*(.*)$/);
        if (m) {
          const n = Number(m[1]);
          const color = m[2].trim() || 'sem-cor';
          counts[color] = (counts[color] || 0) + n;
        } else {
          // if no leading number, count as 1 for the whole token
          counts[p] = (counts[p] || 0) + 1;
        }
      });
    });
    // Convert to array sorted by value desc
    return Object.entries(counts).map(([color, value]) => ({ color, value })).sort((a,b)=>b.value-a.value);
  }, [rolls, filterSupplier, filterLocation]);

  // Distinct suppliers and locations for filters
  const suppliers = useMemo(() => Array.from(new Set(rolls.map(r => r.supplier).filter(Boolean))), [rolls]);
  const locations = useMemo(() => Array.from(new Set(rolls.map(r => r.location).filter(Boolean))), [rolls]);

  if (!user) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow p-6">
        <h2 className="text-2xl font-semibold mb-4">Entrar — Controle de Rolos</h2>
        <form onSubmit={handleLogin} className="space-y-3">
          <input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Usuário" className="w-full p-2 border rounded" />
          <input value={password} onChange={e=>setPassword(e.target.value)} placeholder="Senha" type="password" className="w-full p-2 border rounded" />
          <button className="w-full py-2 bg-slate-800 text-white rounded">Entrar</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Controle de Rolos</h1>
          <p className="text-sm text-gray-600">Usuário: {user.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportCSV} className="px-3 py-1 border rounded">Exportar CSV</button>
          <button onClick={()=>setShowAdd(true)} className="px-3 py-1 bg-green-600 text-white rounded">+ Novo Rolo</button>
          <button onClick={logout} className="px-3 py-1 border rounded">Sair</button>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white p-4 rounded shadow">
          <div className="flex items-center gap-3 mb-4">
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar por localização, fornecedor, id..." className="flex-1 p-2 border rounded" />
            <div className="text-sm text-gray-500">Total: {rolls.length}</div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-sm text-gray-600">
                <tr>
                  <th>ID</th>
                  <th>Localização</th>
                  <th>Fornecedor</th>
                  <th>Qtd. Rolos</th>
                  <th>Qtd. por Cor</th>
                  <th>Restante</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="py-2 text-sm">{r.id}</td>
                    <td className="py-2 text-sm">{r.location}</td>
                    <td className="py-2 text-sm">{r.supplier||'-'}</td>
                    <td className="py-2 text-sm">{r.quantidade_total}</td>
                    <td className="py-2 text-sm">{r.quantidade_por_cor}</td>
                    <td className={`py-2 text-sm ${Number(r.restante)===0 ? 'text-red-600':'text-green-600'}`}>{r.restante}</td>
                    <td className="py-2 text-sm">
                      <button onClick={()=>setShowCut(r.id)} className="mr-2 text-sm px-2 py-1 border rounded">Registrar Corte</button>
                      <button onClick={()=>setEditing(r)} className="mr-2 text-sm px-2 py-1 border rounded">Editar</button>
                      <button onClick={()=>deleteRoll(r.id)} className="text-sm px-2 py-1 border rounded text-red-600">Remover</button>
                    </td>
                  </tr>
                ))}
                {filtered.length===0 && <tr><td colSpan={7} className="p-4 text-center text-gray-500">Nenhum rolo encontrado</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="bg-white p-4 rounded shadow">
          <h3 className="font-semibold mb-2">Painel — Estoque por Cor</h3>

          <div className="mb-3">
            <label className="block text-sm">Fornecedor</label>
            <select value={filterSupplier} onChange={e=>setFilterSupplier(e.target.value)} className="w-full p-2 border rounded">
              <option value="">— Todos —</option>
              {suppliers.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="mb-3">
            <label className="block text-sm">Localização</label>
            <select value={filterLocation} onChange={e=>setFilterLocation(e.target.value)} className="w-full p-2 border rounded">
              <option value="">— Todas —</option>
              {locations.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <div style={{ width: '100%', height: 300 }}>
            {chartData.length === 0 ? (
              <div className="text-sm text-gray-500 mt-12 text-center">Nenhuma cor encontrada com os filtros atuais.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="color" type="category" width={120} />
                  <Tooltip />
                  <Bar dataKey="value" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <hr className="my-3" />

          <h4 className="font-medium">Últimas movimentações</h4>
          <ul className="text-sm mt-2 space-y-2 max-h-40 overflow-auto">
            {transactions.slice(0,8).map(t => (
              <li key={t.id} className="text-gray-600">[{t.type}] {t.note} — {new Date(t.when).toLocaleString()}</li>
            ))}
            {transactions.length===0 && <li className="text-gray-500">Sem movimentações</li>}
          </ul>
        </aside>
      </main>

      {showAdd && (
        <Modal onClose={()=>setShowAdd(false)}>
          <AddEditForm onSubmit={data => { addRoll(data); setShowAdd(false); }} onCancel={()=>setShowAdd(false)} />
        </Modal>
      )}

      {editing && (
        <Modal onClose={()=>setEditing(null)}>
          <AddEditForm initial={editing} onSubmit={data => { updateRoll(editing.id, data); setEditing(null); }} onCancel={()=>setEditing(null)} />
        </Modal>
      )}

      {showCut && (
        <Modal onClose={()=>setShowCut(null)}>
          <CutForm roll={rolls.find(r=>r.id===showCut)} onSubmit={(data)=>{ registerCut(showCut, data); setShowCut(null); }} onCancel={()=>setShowCut(null)} />
        </Modal>
      )}
    </div>
  );
}

function Modal({ children, onClose }){
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded p-4 w-full max-w-xl shadow">{children}
        <div className="text-right mt-3"><button className="text-sm text-gray-600" onClick={onClose}>Fechar</button></div>
      </div>
    </div>
  );
}

function AddEditForm({ initial={}, onSubmit, onCancel }) {
  const [location, setLocation] = useState(initial.location||"");
  const [supplier, setSupplier] = useState(initial.supplier||"");
  const [quantidade_total, setQtdTotal] = useState(initial.quantidade_total||"");
  const [quantidade_por_cor, setQtdCor] = useState(initial.quantidade_por_cor||"");
  const [notes, setNotes] = useState(initial.notes||"");

  function submit(e){
    e.preventDefault();
    onSubmit({ location, supplier, quantidade_total: Number(quantidade_total), quantidade_por_cor, notes });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="text-lg font-semibold">{initial.id? 'Editar Rolo':'Novo Rolo'}</h3>
      <input required value={location} onChange={e=>setLocation(e.target.value)} placeholder="Localização (ex: Estante A3)" className="w-full p-2 border rounded" />
      <input value={supplier} onChange={e=>setSupplier(e.target.value)} placeholder="Fornecedor / Cliente" className="w-full p-2 border rounded" />
      <div className="flex gap-2">
        <input required value={quantidade_total} onChange={e=>setQtdTotal(e.target.value)} placeholder="Quantidade total de rolos" className="flex-1 p-2 border rounded" />
        <input value={quantidade_por_cor} onChange={e=>setQtdCor(e.target.value)} placeholder="Qtd. por cor (ex: 3 azul, 2 branco)" className="flex-1 p-2 border rounded" />
      </div>
      <textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Observações" className="w-full p-2 border rounded" />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1 border rounded">Cancelar</button>
        <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded">Salvar</button>
      </div>
    </form>
  );
}

function CutForm({ roll, onSubmit, onCancel }) {
  const [cutNumber, setCutNumber] = useState('1');
  const [clientName, setClientName] = useState('');
  const [quantidade_cortada, setQtdCortada] = useState('');
  function submit(e){ e.preventDefault(); onSubmit({ cutNumber, clientName, quantidade_cortada }); }
  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="text-lg font-semibold">Registrar Corte — {roll.location}</h3>
      <div className="text-sm text-gray-600">Restante: <strong>{roll.restante}</strong></div>
      <input value={cutNumber} onChange={e=>setCutNumber(e.target.value)} placeholder="Número do corte" className="w-full p-2 border rounded" />
      <input value={clientName} onChange={e=>setClientName(e.target.value)} placeholder="Nome do cliente" className="w-full p-2 border rounded" />
      <input required value={quantidade_cortada} onChange={e=>setQtdCortada(e.target.value)} placeholder="Quantidade cortada" className="w-full p-2 border rounded" />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1 border rounded">Cancelar</button>
        <button type="submit" className="px-3 py-1 bg-green-600 text-white rounded">Registrar corte</button>
      </div>
    </form>
  );
}

function sampleData(){
  return [
    { id: '1001', location: 'Estante A1', supplier: 'Tecidos Bom', quantidade_total: 10, quantidade_por_cor: '5 azul, 5 branco', restante: 10, notes: 'Malha', createdAt: new Date().toISOString() },
    { id: '1002', location: 'Estante B2', supplier: 'FioFino', quantidade_total: 6, quantidade_por_cor: '3 vermelho, 3 preto', restante: 4, notes: 'Seda', createdAt: new Date().toISOString() },
  ];
}
