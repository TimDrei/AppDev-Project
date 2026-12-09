function Dashboard({ data, setPage, setRentalFilter }) {
  const { inventory, rentals, deposits, categories } = data;
  const [showAllActivity, setShowAllActivity] = useState(false);
  const activeRentals = rentals.filter(
    r => r.Status === "Active" && !r.ActualReturn
);
  const returned      = rentals.filter(r => !!r.ActualReturn);
  const now           = new Date();
  const overdueList   = activeRentals.filter(r => new Date(r.ExpectedBack) < now);
  const availableUnits = inventory.filter(i => Number(i.Archived) === 0 && i.Status === "Available").length;
  const heldTotal     = deposits
    .filter(d => d.RefundStatus === "Held")
    .reduce((a, d) => a + Number(d.AmountHeld), 0);

  // Equipment by category counts
  const catCounts = categories.map(c => ({
    name: c.CategoryName,
    count: inventory.filter(i => i.CategoryName === c.CategoryName && Number(i.Archived) === 0).length,
  }));
  const maxCat = Math.max(...catCounts.map(c => c.count), 1);

  // Rental status breakdown
  const statusBreakdown = [
    { label: "Active",           tone: "green", count: activeRentals.filter(r => new Date(r.ExpectedBack) >= now).length },
    { label: "Overdue",          tone: "rose",  count: overdueList.length },
    { label: "Returned",         tone: "muted", count: returned.length },
  ];

  // Recent activity — derived from latest rentals
  const allActivity = [...rentals]
    .sort((a, b) => new Date(b.DateOut) - new Date(a.DateOut))
    .map(r => ({
      label: r.ActualReturn ? "Rental Returned" : r.Status === "Pending Payment" ? "Payment Pending" : r.Status === "Rejected" ? "Payment Rejected" : "Rental Created",
      sub:   `${r.Item} · ${r.Customer}`,
      date:  fmtDate(r.ActualReturn || r.DateOut),
      tone:  r.ActualReturn ? "green" : "amber",
    }));
  const recentActivity = allActivity.slice(0, 4);

  // Rentals currently out, most recent first, capped for the dashboard table
  const activeRentalsSorted = [...activeRentals].sort((a, b) => new Date(b.DateOut) - new Date(a.DateOut));
  const recentActiveRentals = activeRentalsSorted.slice(0, 5);

  const bottomPanelStyle = {
    background: "var(--card)",
    border: "1px solid var(--line)",
    borderRadius: 14,
    padding: "20px 22px",
    flex: 1,
    minWidth: 0,
  };

  return (
    <>
      {/* ── KPI Cards ── */}
      <div className="cards-grid" style={{marginBottom: 22}}>
        <div className="stat-card clickable" onClick={() => setPage("inventory")}>
          <div className="top">
            <span className="lab" style={{fontSize:12,color:"var(--muted)"}}>Units In Stock</span>
            <div className="ic">{icons.inventory}</div>
          </div>
          <div className="num">{availableUnits}</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span className="lab">Available for rental</span>
            <span style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace"}}>{inventory.filter(i=>Number(i.Archived)===0).length} items total</span>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => { setRentalFilter("On Loan"); setPage("rentals"); }}>
          <div className="top">
            <span className="lab" style={{fontSize:12,color:"var(--muted)"}}>Active Rentals</span>
            <div className="ic" style={{color:"var(--green)"}}>{icons.rentals}</div>
          </div>
          <div className="num">{activeRentals.length}</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span className="lab">Currently out</span>
            <span style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace"}}>{activeRentals.length} rentals</span>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => { setRentalFilter("On Loan"); setPage("rentals"); }}>
          <div className="top">
            <span className="lab" style={{fontSize:12,color:"var(--muted)"}}>Overdue Rentals</span>
            <div className="ic" style={{color:"var(--rose)"}}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
          </div>
          <div className="num" style={{color:"var(--rose)"}}>{overdueList.length}</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span className="lab">Requires follow-up</span>
            <span style={{fontSize:11,color:"var(--rose)",fontFamily:"'IBM Plex Mono',monospace"}}>{overdueList.length > 0 ? "Action needed" : "All clear"}</span>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => setPage("deposits")}>
          <div className="top">
            <span className="lab" style={{fontSize:12,color:"var(--muted)"}}>Deposits Held</span>
            <div className="ic">{icons.deposits}</div>
          </div>
          <div className="num" style={{fontSize:22}}>₱{heldTotal.toLocaleString()}</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span className="lab">Across active rentals</span>
            <span style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace"}}>{activeRentals.length} rentals</span>
          </div>
        </div>
      </div>

      {/* ── Rentals Currently Out table ── */}
      <div className="section-head" style={{marginBottom:14}}>
        <h2>Rentals Currently Out</h2>
        <span
          style={{fontSize:12,color:"var(--amber)",cursor:"pointer",fontFamily:"'IBM Plex Mono',monospace",display:"flex",alignItems:"center",gap:4}}
          onClick={() => { setRentalFilter("On Loan"); setPage("rentals"); }}
        >
          View All ›
        </span>
      </div>
      <Frame style={{marginBottom:22}}>
        <table>
          <thead>
            <tr>
              <th>Rental ID</th><th>Customer</th><th>Item</th>
              <th>Date Out</th><th>Expected Return</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {activeRentals.length === 0 && (
              <tr><td colSpan="6" style={{color:"var(--muted)",textAlign:"center",padding:24}}>No active rentals.</td></tr>
            )}
            {recentActiveRentals.map(r => {
              const isOverdue = new Date(r.ExpectedBack) < now;
              return (
                <tr key={r.RentalID} className="row-clickable" onClick={() => { setRentalFilter("On Loan"); setPage("rentals"); }}>
                  <td><span style={{color:"var(--amber)",fontFamily:"'IBM Plex Mono',monospace",fontSize:12}}>RNT-{r.RentalID}</span></td>
                  <td>
                    <div style={{fontWeight:600,fontSize:13}}>{r.Customer}</div>
                  </td>
                  <td>{r.Item}</td>
                  <td className="mono-cell">{fmtDate(r.DateOut)}</td>
                  <td className="mono-cell" style={{color: isOverdue ? "var(--rose)" : "inherit", fontWeight: isOverdue ? 600 : 400}}>
                    {fmtDate(r.ExpectedBack)}
                  </td>
                  <td><Chip tone={isOverdue ? "rose" : "green"}>{isOverdue ? "Overdue" : "Active"}</Chip></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Frame>

      {/* ── Bottom 3-panel row ── */}
      <div style={{display:"flex", gap:14, flexWrap:"wrap"}}>

        {/* Equipment by Category */}
        <div style={bottomPanelStyle}>
          <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,marginBottom:16,textTransform:"uppercase"}}>Equipment by Category</div>
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {catCounts.map(c => (
              <div key={c.name}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:6}}>
                  <span>{c.name}</span>
                  <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:12,color:"var(--muted)"}}>{c.count}</span>
                </div>
                <div style={{height:4,background:"var(--line)",borderRadius:4,overflow:"hidden"}}>
                  <div style={{height:"100%",width:"100%",background:"var(--amber)",borderRadius:4}}></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Rental Status */}
        <div style={bottomPanelStyle}>
          <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,marginBottom:16,textTransform:"uppercase"}}>Rental Status</div>
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {statusBreakdown.map(s => (
              <div
                key={s.label}
                style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}}
                onClick={() => { setRentalFilter(s.label === "Returned" ? "Returned" : "On Loan"); setPage("rentals"); }}
              >
                <div style={{display:"flex",alignItems:"center",gap:9}}>
                  <span style={{width:8,height:8,borderRadius:"50%",background:`var(--${s.tone})`}}></span>
                  <span style={{fontSize:13}}>{s.label}</span>
                </div>
                <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:13,fontWeight:600}}>{s.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div style={bottomPanelStyle}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
            <span style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,textTransform:"uppercase"}}>Recent Activity</span>
            {allActivity.length > 4 && (
              <span style={{fontSize:11.5,color:"var(--amber)",cursor:"pointer",fontWeight:600}} onClick={() => setShowAllActivity(true)}>View All</span>
            )}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {recentActivity.length === 0 && <span style={{fontSize:13,color:"var(--muted)"}}>No activity yet.</span>}
            {recentActivity.map((a, i) => (
              <div key={i}>
                <div style={{fontSize:13,fontWeight:500}}>{a.label}</div>
                <div style={{fontSize:11.5,color:"var(--muted)",marginTop:2}}>{a.sub} · {a.date}</div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {showAllActivity && (
        <Modal title="All Recent Activity" onClose={() => setShowAllActivity(false)} width={420}>
          <div style={{display:"flex",flexDirection:"column",gap:14,maxHeight:420,overflowY:"auto"}}>
            {allActivity.map((a, i) => (
              <div key={i}>
                <div style={{fontSize:13,fontWeight:500}}>{a.label}</div>
                <div style={{fontSize:11.5,color:"var(--muted)",marginTop:2}}>{a.sub} · {a.date}</div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

function CategoriesPage({ data, setPage, setCategoryFilter }) {
  const { categories, inventory } = data;
  const openCategory = (categoryName) => {
    setCategoryFilter(categoryName);
    setPage("inventory");
  };
  return (
    <div className="cards-grid">
      {categories.map(c => (
        <div className="stat-card clickable" key={c.CategoryID} onClick={() => openCategory(c.CategoryName)}>
          <div className="top">
            <span className="lab" style={{fontSize:11,color:"var(--muted)"}}>CAT-{String(c.CategoryID).padStart(2,"0")}</span>
            <div className="ic">{icons.categories}</div>
          </div>
          <div className="num" style={{fontSize:22, marginTop:18}}>{c.CategoryName}</div>
          <div style={{marginTop:14,paddingTop:12,borderTop:"1px solid var(--line)",display:"flex",justifyContent:"space-between"}}>
            <span className="lab">Units</span>
            <span className="mono" style={{fontSize:13}}>{inventory.filter(i => i.CategoryName === c.CategoryName).length}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function InventoryPage({ data, categoryFilter, setCategoryFilter }) {
  const { inventory, categories, refetch } = data;
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ SerialNumber:"", CategoryID:"", ItemName:"", Description:"", RentalRate:"", ConditionStatus:"Good", Status:"Available", Image:null });
  const [imagePreview, setImagePreview] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;
  const statuses = ["All","Available","Reserved","Rented","Maintenance","Archived"];
  const categoryOptions = ["All", ...categories.map(c => c.CategoryName)];
  const rows = inventory.filter(i => {
    const isArchived = Number(i.Archived) === 1;
    const matchesCategory = categoryFilter === "All" || i.CategoryName === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q
      || i.ItemName.toLowerCase().includes(q)
      || i.SerialNumber.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filter === "Archived") return isArchived && matchesCategory;
    if (isArchived) return false;
    return (filter === "All" || i.Status === filter) && matchesCategory;
  });
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const submit = () => {
    if (!form.SerialNumber || !form.CategoryID || !form.ItemName) {
      setFormError("Serial number, category, and item name are required.");
      return;
    }
    setSaving(true);
    setFormError(null);

    const body = new FormData();
    body.append("action", "add");
    body.append("SerialNumber", form.SerialNumber);
    body.append("CategoryID", form.CategoryID);
    body.append("ItemName", form.ItemName);
    body.append("Description", form.Description || "");
    body.append("ConditionStatus", form.ConditionStatus);
    body.append("Status", form.Status);
    body.append("RentalRate", form.RentalRate || 0);
    if (form.Image) body.append("Image", form.Image);

    fetch("inventory.php", { method: "POST", body })
      .then(r => r.json())
      .then(res => {
        setSaving(false);
        if (res.success) {
          setShowForm(false);
          setForm({ SerialNumber:"", CategoryID:"", ItemName:"", Description:"", RentalRate:"", ConditionStatus:"Good", Status:"Available", Image:null });
          setImagePreview(null);
          refetch();
        } else {
          setFormError(res.error || "Something went wrong.");
        }
      })
      .catch(() => { setSaving(false); setFormError("Could not reach the server."); });
  };

  const restoreItem = (serial) => {
    fetch("inventory.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore", SerialNumber: serial }),
    })
      .then(r => r.json())
      .then(res => { if (res.success) refetch(); })
      .catch(() => {});
  };

  const confirmDelete = () => {
    setSaving(true);
    setFormError(null);
    fetch("inventory.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", SerialNumber: deletingItem.SerialNumber }),
    })
      .then(r => r.json())
      .then(res => {
        setSaving(false);
        if (res.success) {
          setDeletingItem(null);
          refetch();
        } else {
          setFormError(res.error || "Something went wrong.");
        }
      })
      .catch(() => { setSaving(false); setFormError("Could not reach the server."); });
  };

  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editImagePreview, setEditImagePreview] = useState(null);
  const [editError, setEditError] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [confirmAdd, setConfirmAdd] = useState(false);
  const [confirmEdit, setConfirmEdit] = useState(false);

  const submitEdit = () => {
    setEditSaving(true);
    setEditError(null);

    const body = new FormData();
    body.append("action", "edit");
    body.append("SerialNumber", editForm.SerialNumber);
    body.append("ItemName", editForm.ItemName);
    body.append("Description", editForm.Description || "");
    body.append("RentalRate", editForm.RentalRate || 0);
    body.append("CategoryID", editForm.CategoryID);
    body.append("ConditionStatus", editForm.ConditionStatus);
    body.append("Status", editForm.Status);
    if (editForm.Image) body.append("Image", editForm.Image);

    fetch("inventory.php", { method: "POST", body })
      .then(r => r.json())
      .then(res => {
        setEditSaving(false);
        if (res.success) { setEditingItem(null); setEditImagePreview(null); refetch(); }
        else setEditError(res.error || "Something went wrong.");
      })
      .catch(() => { setEditSaving(false); setEditError("Could not reach the server."); });
  };

  return (
    <>
      <div style={{position:"relative", marginBottom:14, maxWidth:320}}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2"
          style={{position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none"}}>
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="text"
          placeholder="Search by name or serial number…"
          value={search}
          onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
          style={{...inputStyle, paddingLeft:36}}
        />
      </div>
      <div className="pill-row" style={{justifyContent:"space-between", display:"flex", flexWrap:"wrap", gap:10}}>
        <div style={{display:"flex", gap:8, flexWrap:"wrap"}}>
          {statuses.map(s => (
            <div key={s} className={`pill ${filter===s ? "on":""}`} onClick={() => { setFilter(s); setCurrentPage(1); }}>{s}</div>
          ))}
        </div>
        <div style={{display:"flex", gap:8, flexWrap:"wrap"}}>
          {categoryOptions.map(c => (
            <div key={c} className={`pill ${categoryFilter===c ? "on":""}`} onClick={() => { setCategoryFilter(c); setCurrentPage(1); }}>{c}</div>
          ))}
        </div>
        <div className="pill" style={{background:"var(--amber)", color:"#1A1320", borderColor:"var(--amber)", fontWeight:600}} onClick={() => setShowForm(true)}>
          + Add Item
        </div>
      </div>
      <Frame>
        <table>
          <thead><tr><th></th><th>Serial No.</th><th>Item</th><th>Category</th><th>Condition</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {pageRows.map(i => (
              <tr key={i.SerialNumber}>
                <td>
                  {i.ImagePath
                    ? <img src={i.ImagePath} alt={i.ItemName} className="thumb" />
                    : <div className="thumb thumb-empty">{icons.inventory}</div>}
                </td>
                <td className="mono-cell">{i.SerialNumber}</td>
                <td className="empty-name">{i.ItemName}</td>
                <td>{i.CategoryName}</td>
                <td>{i.ConditionStatus}</td>
                <td><Chip tone={statusTone(i.Status)}>{i.Status}</Chip></td>
                <td>
                  <div style={{display:"flex", alignItems:"center", gap:10}}>
                    {Number(i.Archived) === 1 ? (
                      <span
                        style={{fontSize:11.5, color:"var(--amber)", cursor:"pointer", fontWeight:600}}
                        onClick={() => restoreItem(i.SerialNumber)}
                      >
                        Restore
                      </span>
                    ) : (
                      <>
                        <span
                          title="Edit item"
                          style={{cursor:"pointer", color:"var(--muted)", display:"flex", alignItems:"center"}}
                          onClick={() => { setEditingItem(i); setEditForm({ SerialNumber:i.SerialNumber, ItemName:i.ItemName, Description:i.Description||"", RentalRate:i.RentalRate||"", CategoryID: categories.find(c=>c.CategoryName===i.CategoryName)?.CategoryID||"", ConditionStatus:i.ConditionStatus, Status:i.Status, Image:null }); setEditImagePreview(i.ImagePath || null); setEditError(null); }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </span>
                        {i.Status !== "Rented" && i.Status !== "Reserved" && (
                          <span
                            title="Archive item"
                            style={{cursor:"pointer", color:"var(--rose)", display:"flex", alignItems:"center"}}
                            onClick={() => { setDeletingItem(i); setFormError(null); }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Frame>

      {totalPages > 1 && (
        <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:14, padding:"0 4px"}}>
          <span style={{fontSize:12, color:"var(--muted)", fontFamily:"'IBM Plex Mono',monospace"}}>
            {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, rows.length)} of {rows.length} items
          </span>
          <div style={{display:"flex", gap:6}}>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safePage === 1}
              style={{padding:"6px 13px", borderRadius:8, border:"1px solid var(--line)", background:"var(--card)", color: safePage === 1 ? "var(--muted)" : "var(--text)", cursor: safePage === 1 ? "default" : "pointer", fontSize:12, fontFamily:"'Inter',sans-serif"}}
            >
              ← Prev
            </button>
            {Array.from({length: totalPages}, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .reduce((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push("...");
                acc.push(p);
                return acc;
              }, [])
              .map((p, idx) => p === "..." ? (
                <span key={`ellipsis-${idx}`} style={{padding:"6px 4px", color:"var(--muted)", fontSize:12}}>…</span>
              ) : (
                <button
                  key={p}
                  onClick={() => setCurrentPage(p)}
                  style={{padding:"6px 11px", borderRadius:8, border:"1px solid", borderColor: p === safePage ? "var(--amber)" : "var(--line)", background: p === safePage ? "var(--amber)" : "var(--card)", color: p === safePage ? "#1A1320" : "var(--text)", cursor:"pointer", fontSize:12, fontWeight: p === safePage ? 600 : 400, fontFamily:"'Inter',sans-serif"}}
                >
                  {p}
                </button>
              ))
            }
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              style={{padding:"6px 13px", borderRadius:8, border:"1px solid var(--line)", background:"var(--card)", color: safePage === totalPages ? "var(--muted)" : "var(--text)", cursor: safePage === totalPages ? "default" : "pointer", fontSize:12, fontFamily:"'Inter',sans-serif"}}
            >
              Next →
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <Modal title="Add Inventory Item" onClose={() => setShowForm(false)}>
          <div>
            <FormField label="Photo">
              <div style={{display:"flex", alignItems:"center", gap:12}}>
                <div className="thumb thumb-large">
                  {imagePreview ? <img src={imagePreview} alt="Preview" /> : icons.inventory}
                </div>
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  onChange={e => {
                    const file = e.target.files[0] || null;
                    setForm({...form, Image:file});
                    setImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                />
              </div>
            </FormField>
            <FormField label="Serial Number">
              <input style={inputStyle} value={form.SerialNumber} onChange={e => setForm({...form, SerialNumber:e.target.value})} placeholder="e.g. CR5-0099" />
            </FormField>
            <FormField label="Item Name">
              <input style={inputStyle} value={form.ItemName} onChange={e => setForm({...form, ItemName:e.target.value})} placeholder="e.g. Canon EOS R6" />
            </FormField>
            <FormField label="Description (shown to customers)">
              <input style={inputStyle} maxLength={150} value={form.Description} onChange={e => setForm({...form, Description:e.target.value})} placeholder="Short, one-line guidance for renters" />
            </FormField>
            <FormField label="Rental Rate (₱/day)">
              <input type="number" min="0" style={inputStyle} value={form.RentalRate || ""} onChange={e => setForm({...form, RentalRate:e.target.value})} placeholder="e.g. 1500" />
            </FormField>
            <FormField label="Category">
              <select style={inputStyle} value={form.CategoryID} onChange={e => setForm({...form, CategoryID:e.target.value})}>
                <option value="">Select a category</option>
                {categories.map(c => <option key={c.CategoryID} value={c.CategoryID}>{c.CategoryName}</option>)}
              </select>
            </FormField>
            <FormField label="Condition">
              <select style={inputStyle} value={form.ConditionStatus} onChange={e => setForm({...form, ConditionStatus:e.target.value})}>
                <option>Excellent</option><option>Good</option><option>Fair</option><option>Damaged</option>
              </select>
            </FormField>
            <FormField label="Status">
              <select style={inputStyle} value={form.Status} onChange={e => setForm({...form, Status:e.target.value})}>
                <option>Available</option><option>Rented</option><option>Maintenance</option>
              </select>
            </FormField>
            {formError && <p style={{color:"var(--rose)", fontSize:12.5, marginTop:4}}>{formError}</p>}
            <button type="button" style={buttonStyle} disabled={saving} onClick={() => {
              if (!form.SerialNumber || !form.CategoryID || !form.ItemName) {
                setFormError("Serial number, category, and item name are required.");
                return;
              }
              setFormError(null);
              setConfirmAdd(true);
            }}>{saving ? "Saving…" : "Add to Inventory"}</button>
          </div>
        </Modal>
      )}

      {deletingItem && (
        <Modal title="Archive Item" onClose={() => setDeletingItem(null)}>
          <p style={{fontSize:13.5, color:"var(--muted)", marginBottom:16}}>
            Archive <strong style={{color:"var(--text)"}}>{deletingItem.ItemName}</strong> ({deletingItem.SerialNumber})? It'll be hidden from inventory but its rental history stays intact.
          </p>
          {formError && <p style={{color:"var(--rose)", fontSize:12.5, marginBottom:10}}>{formError}</p>}
          <button
            style={{...buttonStyle, background:"var(--rose)", color:"#fff"}}
            disabled={saving}
            onClick={confirmDelete}
          >
            {saving ? "Archiving…" : "Archive Item"}
          </button>
        </Modal>
      )}

      {editingItem && (
        <Modal title={`Edit — ${editingItem.ItemName}`} onClose={() => setEditingItem(null)}>
          <div>
            <FormField label="Photo">
              <div style={{display:"flex", alignItems:"center", gap:12}}>
                <div className="thumb thumb-large">
                  {editImagePreview
                    ? <img src={editImagePreview} alt="" />
                    : icons.inventory}
                </div>
                <label style={{...buttonStyle, width:"auto", padding:"8px 14px", marginTop:0, display:"inline-block", cursor:"pointer", textAlign:"center"}}>
                  Change Image
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{display:"none"}}
                    onChange={e => {
                      const file = e.target.files[0];
                      if (!file) return;
                      setEditForm({...editForm, Image:file});
                      setEditImagePreview(URL.createObjectURL(file));
                    }}
                  />
                </label>
              </div>
            </FormField>
            <FormField label="Item Name">
              <input style={inputStyle} value={editForm.ItemName} onChange={e => setEditForm({...editForm, ItemName:e.target.value})} />
            </FormField>
            <FormField label="Description (shown to customers)">
              <input style={inputStyle} maxLength={150} value={editForm.Description} onChange={e => setEditForm({...editForm, Description:e.target.value})} placeholder="Short, one-line guidance for renters" />
            </FormField>
            <FormField label="Rental Rate (₱/day)">
              <input type="number" min="0" style={inputStyle} value={editForm.RentalRate} onChange={e => setEditForm({...editForm, RentalRate:e.target.value})} placeholder="e.g. 1500" />
            </FormField>
            <FormField label="Category">
              <select style={inputStyle} value={editForm.CategoryID} onChange={e => setEditForm({...editForm, CategoryID:e.target.value})}>
                {categories.map(c => <option key={c.CategoryID} value={c.CategoryID}>{c.CategoryName}</option>)}
              </select>
            </FormField>
            <FormField label="Condition">
              <select style={inputStyle} value={editForm.ConditionStatus} onChange={e => setEditForm({...editForm, ConditionStatus:e.target.value})}>
                <option>Excellent</option><option>Good</option><option>Fair</option><option>Damaged</option>
              </select>
            </FormField>
            <FormField label="Status">
              <select style={inputStyle} value={editForm.Status} disabled={editingItem.Status === "Reserved"} onChange={e => setEditForm({...editForm, Status:e.target.value})}>
                {editingItem.Status === "Reserved" && <option disabled>Reserved</option>}
                <option>Available</option><option>Rented</option><option>Maintenance</option>
              </select>
            </FormField>
            {editError && <p style={{color:"var(--rose)", fontSize:12.5, marginTop:4}}>{editError}</p>}
            <button type="button" style={buttonStyle} disabled={editSaving} onClick={() => setConfirmEdit(true)}>
              {editSaving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </Modal>
      )}
      {confirmAdd && (
        <ConfirmDialog
          title="Add to Inventory"
          message={`Add "${form.ItemName}" (${form.SerialNumber}) to inventory?`}
          confirmLabel="Add Item"
          confirmTone="amber"
          onConfirm={() => { setConfirmAdd(false); submit(); }}
          onCancel={() => setConfirmAdd(false)}
        />
      )}
      {confirmEdit && (
        <ConfirmDialog
          title="Save Changes"
          message={`Save changes to "${editForm.ItemName}"?`}
          confirmLabel="Save Changes"
          confirmTone="amber"
          onConfirm={() => { setConfirmEdit(false); submitEdit(); }}
          onCancel={() => setConfirmEdit(false)}
        />
      )}
    </>
  );
}

function CustomersPage({ data }) {
  const { customers, refetch } = data;
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ FirstName:"", MiddleName:"", LastName:"", IDType:"School ID", ContactNumber:"" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const filters = ["All","Verified","Pending","Unverified"];
  const q = search.trim().toLowerCase();
  useEffect(() => { setPage(1); }, [filter, search]);
  const rows = customers.filter(c => {
    if (filter !== "All" && (c.VerificationStatus || "Unverified") !== filter) return false;
    if (!q) return true;
    const idStr = `cus-${String(c.CustomerID).padStart(3,"0")}`;
    return c.FullName.toLowerCase().includes(q) || idStr.includes(q) || String(c.CustomerID).includes(q);
  }).sort((a, b) => b.CustomerID - a.CustomerID);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageItems = rows.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE);

  const submit = (e) => {
    e.preventDefault();
    if (!form.FirstName || !form.LastName) {
      setFormError("First and last name are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    fetch("customers.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, action: "add" }),
    })
      .then(r => r.json())
      .then(res => {
        setSaving(false);
        if (res.success) {
          setShowForm(false);
          setForm({ FirstName:"", MiddleName:"", LastName:"", IDType:"School ID", ContactNumber:"" });
          refetch();
        } else {
          setFormError(res.error || "Something went wrong.");
        }
      })
      .catch(() => { setSaving(false); setFormError("Could not reach the server."); });
  };

  return (
    <>
      <div className="pill-row" style={{justifyContent:"space-between", display:"flex", flexWrap:"wrap", gap:10}}>
        <div style={{display:"flex", gap:8, flexWrap:"wrap", alignItems:"center"}}>
          {filters.map(f => (
            <div key={f} className={`pill ${filter===f ? "on":""}`} onClick={() => setFilter(f)}>{f}</div>
          ))}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or customer ID…"
            style={{...inputStyle, width:220, padding:"7px 12px", fontSize:12.5}}
          />
        </div>
        </div>
      <Frame>
        <table>
          <thead><tr><th>Customer ID</th><th>First Name</th><th>Last Name</th><th>ID Type</th><th>Contact</th><th>Verification</th></tr></thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan="6" style={{color:"var(--muted)",textAlign:"center",padding:24}}>No customers match your search.</td></tr>
            )}
            {pageItems.map(c => (
              <tr key={c.CustomerID}>
                <td className="mono-cell">CUS-{String(c.CustomerID).padStart(3,"0")}</td>
                <td className="empty-name">{c.FirstName}</td>
                <td className="empty-name">{c.LastName}</td>
                <td>{c.IDType}</td>
                <td className="mono-cell">{c.ContactNumber}</td>
                <td>
                  {c.VerificationStatus === "Pending" ? (
                    <Chip tone="amber">Pending Review</Chip>
                  ) : (
                    <Chip tone={c.VerificationStatus === "Verified" ? "green" : "rose"}>{c.VerificationStatus || "Unverified"}</Chip>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Frame>
      {rows.length > 0 && (
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:14}}>
          <span style={{fontSize:12, color:"var(--muted)"}}>
            Showing {(page-1)*PAGE_SIZE+1}–{Math.min(page*PAGE_SIZE, rows.length)} of {rows.length}
          </span>
          <div style={{display:"flex", gap:8}}>
            <button disabled={page===1} onClick={() => setPage(p => p-1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===1?0.4:1, cursor: page===1?"default":"pointer"}}>Prev</button>
            <span style={{fontSize:12.5, color:"var(--muted)", alignSelf:"center"}}>Page {page} of {totalPages}</span>
            <button disabled={page===totalPages} onClick={() => setPage(p => p+1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===totalPages?0.4:1, cursor: page===totalPages?"default":"pointer"}}>Next</button>
          </div>
        </div>
      )}
      </>
  );
}

function RentalsPage({ data, rentalFilter, setRentalFilter }) {
  const { rentals, customers, inventory, refetch } = data;
  const [showForm, setShowForm] = useState(false);
  const [returningId, setReturningId] = useState(null);
  const [form, setForm] = useState({ CustomerID:"", SerialNumber:"", ExpectedBack:"", DepositAmount:"" });
  const [refundChoice, setRefundChoice] = useState("Full Refund");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [confirmReturn, setConfirmReturn] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedRental, setSelectedRental] = useState(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const filters = ["All","On Loan","Returned","Pending Payment","Rejected"];
  const returnRental = rentals.find(rental => rental.RentalID === returningId);
  const lateDays = Number(returnRental?.LateDays || 0);
  const dailyPenalty = Number(returnRental?.LateFeeDailyRate || 0);
  const heldDeposit = Math.max(0, Number(returnRental?.HeldDeposit || 0));
  const lateFee = Math.min(heldDeposit, lateDays * dailyPenalty);
  const afterLateFee = Math.round((heldDeposit - lateFee) * 100) / 100;

  const availableItems = inventory.filter(i => i.Status === "Available");
  const q = search.trim().toLowerCase();
  useEffect(() => { setPage(1); }, [rentalFilter, search]);
  const rows = rentals.filter(r => {
    const status = r.ActualReturn ? "Returned" : r.Status === "Active" ? "On Loan" : r.Status;
    if (rentalFilter !== "All" && rentalFilter !== status) {
      return false;
    }
    if (!q) return true;
    return String(r.RentalID).includes(q) ||
      r.Customer.toLowerCase().includes(q) ||
      r.Item.toLowerCase().includes(q);
  }).sort((a, b) => b.RentalID - a.RentalID);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageItems = rows.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE);

  const submitRental = (e) => {
    e.preventDefault();
    if (!form.CustomerID || !form.SerialNumber || !form.ExpectedBack) {
      setFormError("Customer, item, and expected return date are all required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    fetch("rentals.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, action: "create" }),
    })
      .then(r => r.json())
      .then(res => {
        setSaving(false);
        if (res.success) {
          setShowForm(false);
          setForm({ CustomerID:"", SerialNumber:"", ExpectedBack:"", DepositAmount:"" });
          refetch();
        } else {
          setFormError(res.error || "Something went wrong.");
        }
      })
      .catch(() => { setSaving(false); setFormError("Could not reach the server."); });
  };

  const submitReturn = (e) => {
    e.preventDefault();
    setSaving(true);
    fetch("rentals.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "return", RentalID: returningId, RefundStatus: refundChoice }),
    })
      .then(r => r.json())
      .then(res => {
        setSaving(false);
        if (res.success) {
          setReturningId(null);
          refetch();
        } else {
          setFormError(res.error || "Something went wrong.");
        }
      })
      .catch(() => { setSaving(false); setFormError("Could not reach the server."); });
  };

  return (
    <>
      <div className="pill-row" style={{justifyContent:"space-between", display:"flex", flexWrap:"wrap", gap:10}}>
        <div style={{display:"flex", gap:8, flexWrap:"wrap", alignItems:"center"}}>
          {filters.map(f => (
            <div key={f} className={`pill ${rentalFilter===f ? "on":""}`} onClick={() => setRentalFilter(f)}>{f}</div>
          ))}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by rental ID, customer, or item…"
            style={{...inputStyle, width:240, padding:"7px 12px", fontSize:12.5}}
          />
        </div>
        </div>
      <Frame>
        <table>
          <thead><tr><th>Rental ID</th><th>Customer ID</th><th>Customer</th><th>Item</th><th>Date out</th><th>Expected back</th><th>Actual return</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan="9" style={{color:"var(--muted)",textAlign:"center",padding:24}}>No rentals match your search.</td></tr>
            )}
            {pageItems.map(r => {
              const itemNames = r.Item.split(", ");
              return (
              <tr key={r.RentalID} className="row-clickable" onClick={() => setSelectedRental(r)}>
                <td className="mono-cell">RNT-{r.RentalID}</td>
                <td className="mono-cell">CUS-{String(r.CustomerID).padStart(3,"0")}</td>
                <td>{r.Customer}</td>
                <td>
                  <span style={{display:"inline-flex", alignItems:"center", gap:6}}>
                    <span>{itemNames[0]}</span>
                    {itemNames.length > 1 && (
                      <span style={{opacity:0.45, fontSize:11.5, fontWeight:700}}>+{itemNames.length - 1}</span>
                    )}
                  </span>
                </td>
                <td className="mono-cell">{fmtDate(r.DateOut)}</td>
                <td className="mono-cell">{fmtDate(r.ExpectedBack)}</td>
                <td className="mono-cell">{r.ActualReturn ? fmtDate(r.ActualReturn) : "—"}</td>
                <td>
                  {(() => {
                    const isActive = r.Status === "Active" && !r.ActualReturn;
                    const isOverdue = isActive && new Date(r.ExpectedBack) < new Date();
                    const label = r.ActualReturn ? "Returned" : isOverdue ? "Overdue" : isActive ? "On loan" : r.Status;
                    const tone = isOverdue || label === "Rejected" ? "rose" : label === "Pending Payment" ? "amber" : statusTone(r.ActualReturn ? "Done" : isActive ? "Rented" : label);
                    return <Chip tone={tone}>{label}</Chip>;
                  })()}
                </td>
                <td onClick={e => e.stopPropagation()}>
                  {r.Status === "Active" && !r.ActualReturn && (
                    <span
                      style={{fontSize:11.5, color:"var(--amber)", cursor:"pointer", fontWeight:600}}
                      onClick={() => { setReturningId(r.RentalID); setRefundChoice("Full Refund"); setFormError(null); }}
                    >
                      Mark Returned
                    </span>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </Frame>
      {rows.length > 0 && (
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:14}}>
          <span style={{fontSize:12, color:"var(--muted)"}}>
            Showing {(page-1)*PAGE_SIZE+1}–{Math.min(page*PAGE_SIZE, rows.length)} of {rows.length}
          </span>
          <div style={{display:"flex", gap:8}}>
            <button disabled={page===1} onClick={() => setPage(p => p-1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===1?0.4:1, cursor: page===1?"default":"pointer"}}>Prev</button>
            <span style={{fontSize:12.5, color:"var(--muted)", alignSelf:"center"}}>Page {page} of {totalPages}</span>
            <button disabled={page===totalPages} onClick={() => setPage(p => p+1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===totalPages?0.4:1, cursor: page===totalPages?"default":"pointer"}}>Next</button>
          </div>
        </div>
      )}

      {selectedRental && (
        <Modal title={`Rental RNT-${selectedRental.RentalID}`} onClose={() => setSelectedRental(null)}>
          <div style={{fontSize:11,color:"var(--muted)",textTransform:"uppercase",letterSpacing:0.5,marginBottom:8}}>Item(s) Rented</div>
          {selectedRental.ItemDetails && selectedRental.ItemDetails.length
            ? selectedRental.ItemDetails.map((it, idx, arr) => (
                <div key={idx} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom: idx < arr.length - 1 ? "1px solid var(--line)" : "none"}}>
                  <span style={{fontSize:13.5,fontWeight:500}}>{it.ItemName}</span>
                  <span style={{fontSize:11.5,color:"var(--amber)",fontFamily:"'IBM Plex Mono',monospace",background:"var(--card-hover)",padding:"2px 8px",borderRadius:6,flexShrink:0,marginLeft:10}}>{it.SerialNumber}</span>
                </div>
              ))
            : <div style={{fontSize:13.5}}>{selectedRental.Item}</div>
          }
          <div style={{display:"flex",gap:20,marginTop:16}}>
            <div>
              <div style={{fontSize:11,color:"var(--muted)",textTransform:"uppercase",letterSpacing:0.5,marginBottom:5}}>Date Out</div>
              <div style={{fontSize:13.5}} className="mono-cell">{fmtDate(selectedRental.DateOut) || "—"}</div>
            </div>
            <div>
              <div style={{fontSize:11,color:"var(--muted)",textTransform:"uppercase",letterSpacing:0.5,marginBottom:5}}>Expected Back</div>
              <div style={{fontSize:13.5}} className="mono-cell">{fmtDate(selectedRental.ExpectedBack) || "—"}</div>
            </div>
          </div>
          <div style={{marginTop:12}}>
            <div style={{fontSize:11,color:"var(--muted)",textTransform:"uppercase",letterSpacing:0.5,marginBottom:5}}>Customer</div>
            <div style={{fontSize:13.5}}>{selectedRental.Customer} <span className="mono-cell">(CUS-{String(selectedRental.CustomerID).padStart(3,"0")})</span></div>
          </div>
        </Modal>
      )}

      {returningId && (
        <Modal title={`Return RNT-${returningId}`} onClose={() => setReturningId(null)}>
          <form onSubmit={submitReturn}>
            <FormField label="Refund Status">
              <select style={inputStyle} value={refundChoice} onChange={e => setRefundChoice(e.target.value)}>
                <option>Full Refund</option><option>Partial Refund</option><option>Forfeited</option>
              </select>
            </FormField>
            {lateDays > 0 && (
              <p style={{color:"var(--muted)",fontSize:13}}>
                Estimated late fee for {lateDays} day(s) at ₱{dailyPenalty.toFixed(2)} per day.
                The deduction is ₱{lateFee.toFixed(2)}, leaving up to ₱{afterLateFee.toFixed(2)} refundable.
                The fee is finalized when the return is saved.
              </p>
            )}
            {formError && <p style={{color:"var(--rose)", fontSize:12.5, marginTop:4}}>{formError}</p>}
            <button type="button" style={buttonStyle} disabled={saving} onClick={() => setConfirmReturn(true)}>{saving ? "Saving…" : "Confirm Return"}</button>
          </form>
        </Modal>
      )}
      {confirmReturn && (
        <ConfirmDialog
          title="Mark as Returned"
          message={`Mark rental RNT-${returningId} as returned? The late fee is deducted before applying "${refundChoice}".`}
          confirmLabel="Confirm Return"
          confirmTone="green"
          onConfirm={() => { setConfirmReturn(false); submitReturn({ preventDefault:()=>{} }); }}
          onCancel={() => setConfirmReturn(false)}
        />
      )}
      </>
  );
}

function DepositsPage({ data }) {
  const { deposits } = data;
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const filters = ["All","Pending","Held","Full Refund","Partial Refund","Forfeited","Not Collected"];
  const q = search.trim().toLowerCase();
  useEffect(() => { setPage(1); }, [filter, search]);
  const rows = deposits.filter(d => {
    if (filter !== "All" && d.RefundStatus !== filter) return false;
    if (!q) return true;
    return String(d.DepositID).includes(q) ||
      String(d.RentalID).includes(q) ||
      (d.Customer || "").toLowerCase().includes(q) ||
      (d.Item || "").toLowerCase().includes(q);
  }).sort((a, b) => b.DepositID - a.DepositID);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageItems = rows.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE);

  return (
    <>
      <div className="pill-row" style={{justifyContent:"space-between", display:"flex", flexWrap:"wrap", gap:10}}>
        <div style={{display:"flex", gap:8, flexWrap:"wrap", alignItems:"center"}}>
          {filters.map(f => (
            <div key={f} className={`pill ${filter===f ? "on":""}`} onClick={() => setFilter(f)}>{f}</div>
          ))}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by deposit ID, rental ID, or customer…"
            style={{...inputStyle, width:260, padding:"7px 12px", fontSize:12.5}}
          />
        </div>
      </div>
      <Frame>
        <table>
          <thead><tr><th>Deposit ID</th><th>Linked Rental</th><th>Customer</th><th>Amount</th><th>Refund Status</th></tr></thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan="5" style={{color:"var(--muted)",textAlign:"center",padding:24}}>No deposits match your search.</td></tr>
            )}
            {pageItems.map(d => (
              <tr key={d.DepositID}>
                <td className="mono-cell">DEP-{d.DepositID}</td>
                <td className="mono-cell">RNT-{d.RentalID}</td>
                <td>{d.Customer}</td>
                <td className="mono-cell">
                  ₱{Number(d.AmountHeld).toLocaleString()}
                  {Number(d.LateDays) > 0 && (
                    <div style={{color:"var(--muted)",fontSize:12}}>
                      Late fee: ₱{Number(d.LateFeeAmount).toFixed(2)} ({d.LateDays} day(s))
                    </div>
                  )}
                </td>
                <td><Chip tone={statusTone(d.RefundStatus)}>{d.RefundStatus}</Chip></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Frame>
      {rows.length > 0 && (
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:14}}>
          <span style={{fontSize:12, color:"var(--muted)"}}>
            Showing {(page-1)*PAGE_SIZE+1}–{Math.min(page*PAGE_SIZE, rows.length)} of {rows.length}
          </span>
          <div style={{display:"flex", gap:8}}>
            <button disabled={page===1} onClick={() => setPage(p => p-1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===1?0.4:1, cursor: page===1?"default":"pointer"}}>Prev</button>
            <span style={{fontSize:12.5, color:"var(--muted)", alignSelf:"center"}}>Page {page} of {totalPages}</span>
            <button disabled={page===totalPages} onClick={() => setPage(p => p+1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===totalPages?0.4:1, cursor: page===totalPages?"default":"pointer"}}>Next</button>
          </div>
        </div>
      )}
    </>
  );
}

function CompatibilityPage({ data }) {
  const { inventory } = data;
  const [compat, setCompat]     = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selCamera, setSelCamera] = useState("");
  const [selLens,   setSelLens]   = useState("");
  const [notes,     setNotes]     = useState("");
  const [saving,    setSaving]    = useState(false);
  const [err,       setErr]       = useState(null);
  const [confirmAddCompat, setConfirmAddCompat] = useState(false);
  const [confirmRemoveCompat, setConfirmRemoveCompat] = useState(null);
  const [camFilter, setCamFilter]   = useState("");
  const [lensFilter, setLensFilter] = useState("");
  const [search, setSearch]         = useState("");
  const [page, setPage]             = useState(1);
  const PAGE_SIZE = 15;

  useEffect(() => { setPage(1); }, [camFilter, lensFilter, search]);

  const cameraBodies = inventory.filter(i => i.CategoryName === "Camera Bodies" && !Number(i.Archived));
  const lenses       = inventory.filter(i => i.CategoryName === "Lenses"        && !Number(i.Archived));

  const fetchCompat = () =>
    fetch("compatibility.php").then(r => r.json()).then(setCompat).catch(console.error);

  useEffect(() => { fetchCompat(); }, []);

  function isCompatible(cameraSerial, lensSerial) {
    return compat.some(c => c.CameraSerial === cameraSerial && c.LensSerial === lensSerial);
  }

  function getCompatEntry(cameraSerial, lensSerial) {
    return compat.find(c => c.CameraSerial === cameraSerial && c.LensSerial === lensSerial);
  }

  async function addCompat() {
    if (!selCamera || !selLens) { setErr("Select both a camera and a lens."); return; }
    setSaving(true); setErr(null);
    const res = await fetch("compatibility.php", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ action:"add", CameraSerial:selCamera, LensSerial:selLens, Notes:notes }),
    }).then(r => r.json());
    setSaving(false);
    if (res.success) { fetchCompat(); setShowModal(false); setSelCamera(""); setSelLens(""); setNotes(""); }
    else setErr(res.error || "Failed to add.");
  }

  async function removeCompat(id) {
    await fetch("compatibility.php", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ action:"delete", CompatibilityID: id }),
    });
    fetchCompat();
  }

  const checkIcon = (id) => (
    <div style={{display:"flex", flexDirection:"column", alignItems:"center", gap:4}}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2.2">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
      </svg>
      <span
        onClick={() => setConfirmRemoveCompat(id)}
        title="Remove"
        style={{fontSize:10, color:"var(--rose)", cursor:"pointer", fontFamily:"'IBM Plex Mono',monospace", opacity:0.7}}
      >✕</span>
    </div>
  );

  const thStyle = { textAlign:"left", fontFamily:"'IBM Plex Mono',monospace", fontSize:10.5, letterSpacing:0.5, color:"var(--muted)", textTransform:"uppercase", fontWeight:500, padding:"12px 16px", borderBottom:"1px solid var(--line)", whiteSpace:"nowrap" };
  const tdStyle = { padding:"13px 16px", borderBottom:"1px solid var(--line)", textAlign:"center", verticalAlign:"middle" };

  return (
    <>
      <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:18}}>
        <div style={{fontSize:12.5, color:"var(--muted)"}}>Manage camera-lens compatibility. Changes reflect in the customer portal.</div>
        <button onClick={() => setShowModal(true)} style={{...buttonStyle, width:"auto", padding:"9px 18px", marginTop:0}}>
          + Add Compatibility
        </button>
      </div>

      <div style={{display:"flex", gap:10, marginBottom:16, flexWrap:"wrap"}}>
        <input
          placeholder="Search camera or lens…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{...inputStyle, width:220}}
        />
        <select value={camFilter} onChange={e => setCamFilter(e.target.value)} style={{...inputStyle, width:200}}>
          <option value="">All camera bodies</option>
          {cameraBodies.map(c => <option key={c.SerialNumber} value={c.SerialNumber}>{c.ItemName}</option>)}
        </select>
        <select value={lensFilter} onChange={e => setLensFilter(e.target.value)} style={{...inputStyle, width:200}}>
          <option value="">All lenses</option>
          {lenses.map(l => <option key={l.SerialNumber} value={l.SerialNumber}>{l.ItemName}</option>)}
        </select>
      </div>

{(() => {
        const filtered = compat
          .filter(c => (!camFilter || c.CameraSerial === camFilter) && (!lensFilter || c.LensSerial === lensFilter))
          .filter(c => !search || c.CameraName.toLowerCase().includes(search.toLowerCase()) || c.LensName.toLowerCase().includes(search.toLowerCase()));
        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        const pageItems = filtered.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE);
        return (
          <>
            <Frame>
              <table>
                <thead>
                  <tr>
                    <th style={{...thStyle, textAlign:"left"}}>Camera Body</th>
                    <th style={{...thStyle, textAlign:"left"}}>Lens</th>
                    <th style={{...thStyle, textAlign:"left"}}>Notes</th>
                    <th style={thStyle}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map(c => (
                    <tr key={c.CompatibilityID}>
                      <td style={{...tdStyle, textAlign:"left", fontWeight:500, fontSize:13}}>{c.CameraName}</td>
                      <td style={{...tdStyle, textAlign:"left", fontSize:13}}>{c.LensName}</td>
                      <td style={{...tdStyle, textAlign:"left", fontSize:12.5, color:"var(--muted)"}}>{c.Notes || "—"}</td>
                      <td style={tdStyle}>
                        <span onClick={() => setConfirmRemoveCompat(c.CompatibilityID)} style={{fontSize:12, color:"var(--rose)", cursor:"pointer", fontFamily:"'IBM Plex Mono',monospace"}}>Remove</span>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={4} style={{color:"var(--muted)",textAlign:"center",padding:24}}>No compatibility pairs match.</td></tr>
                  )}
                </tbody>
              </table>
            </Frame>
            {filtered.length > 0 && (
              <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:14}}>
                <span style={{fontSize:12, color:"var(--muted)"}}>
                  Showing {(page-1)*PAGE_SIZE+1}–{Math.min(page*PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div style={{display:"flex", gap:8}}>
                  <button disabled={page===1} onClick={() => setPage(p => p-1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===1?0.4:1, cursor: page===1?"default":"pointer"}}>Prev</button>
                  <span style={{fontSize:12.5, color:"var(--muted)", alignSelf:"center"}}>Page {page} of {totalPages}</span>
                  <button disabled={page===totalPages} onClick={() => setPage(p => p+1)} style={{...buttonStyle, width:"auto", padding:"7px 14px", marginTop:0, opacity: page===totalPages?0.4:1, cursor: page===totalPages?"default":"pointer"}}>Next</button>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {showModal && (
        <Modal title="Add Compatibility" width={440} onClose={() => { setShowModal(false); setErr(null); }}>
          <FormField label="Camera Body">
            <SearchableSelect
              value={selCamera}
              onChange={setSelCamera}
              placeholder="— Select camera —"
              options={cameraBodies.map(c => ({ value: c.SerialNumber, label: c.ItemName }))}
            />
          </FormField>
          <FormField label="Lens">
            <SearchableSelect
              value={selLens}
              onChange={setSelLens}
              placeholder="— Select lens —"
              options={lenses.map(l => ({ value: l.SerialNumber, label: l.ItemName }))}
            />
          </FormField>
          <FormField label="Notes (optional)">
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Requires EF adapter" style={inputStyle} />
          </FormField>
          {err && <div style={{color:"var(--rose)", fontSize:12.5, marginBottom:10}}>{err}</div>}
          <button onClick={addCompat} disabled={saving} style={buttonStyle}>{saving ? "Saving…" : "Add Compatibility"}</button>
        </Modal>
      )}
      {confirmAddCompat && (
        <ConfirmDialog
          title="Add Compatibility"
          message={`Mark ${cameraBodies.find(c=>c.SerialNumber===selCamera)?.ItemName || selCamera} as compatible with ${lenses.find(l=>l.SerialNumber===selLens)?.ItemName || selLens}?`}
          confirmLabel="Add Compatibility"
          confirmTone="amber"
          onConfirm={() => { setConfirmAddCompat(false); addCompat(); }}
          onCancel={() => setConfirmAddCompat(false)}
        />
      )}
      {confirmRemoveCompat && (
        <ConfirmDialog
          title="Remove Compatibility"
          message="Remove this camera-lens compatibility pairing? This will update the customer-facing checker immediately."
          confirmLabel="Remove"
          confirmTone="rose"
          onConfirm={() => { removeCompat(confirmRemoveCompat); setConfirmRemoveCompat(null); }}
          onCancel={() => setConfirmRemoveCompat(null)}
        />
      )}
    </>
  );
}

function ReportsPage({ data }) {
  const { rentals, customers, inventory, categories } = data;
  const actualRentals = rentals.filter(r => r.Status === "Active" || r.ActualReturn);
  const returned = actualRentals.filter(r => !!r.ActualReturn);
  const [showAllCustomers, setShowAllCustomers] = useState(false);
  const [selectedKpi, setSelectedKpi] = useState(null);

  // Revenue: sum of deposits for returned rentals (approximation from deposits via rental join)
  // We'll count rental days × use deposit as proxy since we don't have RentalRate in the data
  const totalRentals = actualRentals.length;
  const avgDuration = returned.length === 0 ? 0 : (
    returned.reduce((sum, r) => {
      const days = Math.max(1, Math.round((new Date(r.ActualReturn) - new Date(r.DateOut)) / 86400000));
      return sum + days;
    }, 0) / returned.length
  ).toFixed(1);
  const totalUnits   = inventory.filter(i => Number(i.Archived) === 0).length;
  const rentedNow    = inventory.filter(i => i.Status === "Rented").length;
  const utilization  = totalUnits === 0 ? 0 : Math.round((rentedNow / totalUnits) * 100);

  // Top rented items, split per-item (a rental can carry multiple items) and mapped to their category
  const itemCategory = {};
  inventory.forEach(i => { itemCategory[i.ItemName] = i.CategoryName; });

  const itemCounts = {};
  actualRentals.forEach(r => {
    r.Item.split(", ").forEach(name => {
      itemCounts[name] = (itemCounts[name] || 0) + 1;
    });
  });

  // Top 3 items per category, driven live by the Equipment_Categories table
  const categoryTopItems = categories.map(cat => ({
    category: cat.CategoryName,
    items: Object.entries(itemCounts)
      .filter(([name]) => itemCategory[name] === cat.CategoryName)
      .sort((a,b) => b[1]-a[1])
      .slice(0,3),
  }));

  // Customer activity, latest 4 shown, full list available via "View All"
  const custCounts = {};
  actualRentals.forEach(r => { custCounts[r.Customer] = (custCounts[r.Customer] || 0) + 1; });
  const topCustomers = Object.entries(custCounts).sort((a,b) => b[1]-a[1]);
  const recentCustomers = topCustomers.slice(0,7);

  function getInitials(name) {
    return name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  }

  function CustomerRow([name, count]) {
    const cust = customers.find(c => c.FullName === name);
    return (
      <div key={name} style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14}}>
        <div style={{display:"flex", alignItems:"center", gap:10}}>
          <div style={{width:34,height:34,borderRadius:"50%",background:"var(--amber)",color:"#1A1320",fontFamily:"'Space Grotesk',sans-serif",fontWeight:700,fontSize:12,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            {getInitials(name)}
          </div>
          <div>
            <div style={{fontSize:13,fontWeight:600}}>{name}</div>
            <div style={{fontSize:11,color:"var(--muted)"}}>C-{String(cust?.CustomerID||'').padStart(3,'0')}</div>
          </div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontSize:12,fontFamily:"'IBM Plex Mono',monospace",color:"var(--amber)",fontWeight:600}}>{count} rentals</div>
          <Chip tone={cust?.VerificationStatus === "Verified" ? "green" : "amber"} style={{marginTop:2}}>{cust?.VerificationStatus === "Verified" ? "Active" : "Pending"}</Chip>
        </div>
      </div>
    );
  }

  const panelStyle = { background:"var(--card)", border:"1px solid var(--line)", borderRadius:14, padding:"20px 22px", flex:1, minWidth:0 };

  const kpiInfo = {
    rentals: {
      title: "Total Rentals",
      value: `${totalRentals}`,
      meaning: "Every rental your shop has ever logged — whether it's currently out, already returned, or filed away as an old record.",
      calculation: "A simple running count of all rentals on file.",
      notes: [
        "This is a lifetime total, so it only grows as you rent out more gear — it's not a current snapshot.",
        "Older rentals you've filed away are still included, since they're part of your shop's full rental history.",
      ],
    },
    duration: {
      title: "Avg Rental Duration",
      value: `${avgDuration} days`,
      meaning: "On average, how many days customers hold onto equipment before bringing it back.",
      calculation: "We take every rental that's already been returned, count the days each one was out, then average those together.",
      notes: [
        `This is based on ${returned.length} completed rental${returned.length === 1 ? "" : "s"} so far.`,
        "Rentals that are still out or running late aren't factored in yet — only ones customers have actually returned.",
      ],
    },
    utilization: {
      title: "Equipment Utilization",
      value: `${utilization}%`,
      meaning: "The share of your active gear that's out on rental right now, versus sitting on the shelf.",
      calculation: "The number of items currently rented out, divided by all the active equipment in your catalog.",
      notes: [
        `Right now, ${rentedNow} of ${totalUnits} active item${totalUnits === 1 ? "" : "s"} ${totalUnits === 1 ? "is" : "are"} out on rental.`,
        "A higher percentage means more of your inventory is earning money instead of sitting idle. Retired or filed-away equipment isn't counted, since it's no longer available to rent.",
      ],
    },
  };

  return (
    <>
      {/* KPI row */}
      <div style={{display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:14, marginBottom:20}}>
        <div className="stat-card clickable" onClick={() => setSelectedKpi("rentals")}>
          <div className="lab" style={{fontSize:12,color:"var(--muted)",marginBottom:10}}>Total Rentals</div>
          <div className="num" style={{fontSize:28}}>{totalRentals}</div>
          <div className="lab">All time</div>
        </div>
        <div className="stat-card clickable" onClick={() => setSelectedKpi("duration")}>
          <div className="lab" style={{fontSize:12,color:"var(--muted)",marginBottom:10}}>Avg Rental Duration</div>
          <div className="num" style={{fontSize:28}}>{avgDuration} <span style={{fontSize:16,fontWeight:400}}>days</span></div>
          <div className="lab">Per rental</div>
        </div>
        <div className="stat-card clickable" onClick={() => setSelectedKpi("utilization")}>
          <div className="lab" style={{fontSize:12,color:"var(--muted)",marginBottom:10}}>Equipment Utilization</div>
          <div className="num" style={{fontSize:28}}>{utilization}<span style={{fontSize:16,fontWeight:400}}>%</span></div>
          <div className="lab">Currently rented out</div>
        </div>
      </div>

      {/* Two panels */}
      <div style={{display:"flex", gap:14, flexWrap:"wrap"}}>
        <div style={panelStyle}>
          <div style={{fontFamily:"'Space Grotesk',sans-serif", fontWeight:700, fontSize:15, marginBottom:18}}>Top Rented Equipment</div>
          {categoryTopItems.length === 0 && <span style={{fontSize:13,color:"var(--muted)"}}>No data yet.</span>}
          {categoryTopItems.map((cat, ci) => (
            <div key={cat.category} style={{marginBottom: ci === categoryTopItems.length-1 ? 0 : 18}}>
              <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,textTransform:"uppercase",marginBottom:10}}>{cat.category}</div>
              {cat.items.length === 0 && <span style={{fontSize:12.5,color:"var(--muted)"}}>No rentals yet.</span>}
              {cat.items.map(([item, count], i) => (
                <div key={item} style={{display:"flex", justifyContent:"space-between", alignItems:"center", paddingBottom:10, marginBottom:10, borderBottom:"1px solid var(--line)"}}>
                  <div style={{display:"flex", alignItems:"center", gap:12}}>
                    <span style={{fontFamily:"'IBM Plex Mono',monospace", fontSize:11, color:"var(--muted)", width:20}}>#{i+1}</span>
                    <span style={{fontSize:13}}>{item}</span>
                  </div>
                  <span style={{fontFamily:"'IBM Plex Mono',monospace", fontSize:12, color:"var(--amber)"}}>{count} rentals</span>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div style={panelStyle}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
            <div style={{fontFamily:"'Space Grotesk',sans-serif", fontWeight:700, fontSize:15}}>Customer Activity</div>
            {topCustomers.length > 7 && (
              <span style={{fontSize:11.5,color:"var(--amber)",cursor:"pointer",fontWeight:600}} onClick={() => setShowAllCustomers(true)}>View All</span>
            )}
          </div>
          {recentCustomers.length === 0 && <span style={{fontSize:13,color:"var(--muted)"}}>No data yet.</span>}
          {recentCustomers.map(CustomerRow)}
        </div>
      </div>

      {showAllCustomers && (
        <Modal title="All Customer Activity" onClose={() => setShowAllCustomers(false)} width={420}>
          <div style={{maxHeight:420,overflowY:"auto"}}>
            {topCustomers.map(CustomerRow)}
          </div>
        </Modal>
      )}

      {selectedKpi && (
        <Modal title={kpiInfo[selectedKpi].title} onClose={() => setSelectedKpi(null)} width={420}>
          <div style={{fontFamily:"'Space Grotesk',sans-serif", fontWeight:700, fontSize:26, marginBottom:16}}>
            {kpiInfo[selectedKpi].value}
          </div>
          <div style={{marginBottom:14}}>
            <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,textTransform:"uppercase",marginBottom:5}}>What This Means</div>
            <div style={{fontSize:13, color:"var(--text)", lineHeight:1.6}}>{kpiInfo[selectedKpi].meaning}</div>
          </div>
          <div style={{marginBottom:14}}>
            <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,textTransform:"uppercase",marginBottom:5}}>How We Calculate It</div>
            <div style={{fontSize:13, color:"var(--text)", lineHeight:1.6}}>{kpiInfo[selectedKpi].calculation}</div>
          </div>
          <div>
            <div style={{fontSize:11,color:"var(--muted)",fontFamily:"'IBM Plex Mono',monospace",letterSpacing:0.5,textTransform:"uppercase",marginBottom:5}}>Notes</div>
            <ul style={{margin:0, paddingLeft:18, fontSize:12.5, color:"var(--muted)", lineHeight:1.7}}>
              {kpiInfo[selectedKpi].notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          </div>
        </Modal>
      )}
    </>
  );
}

function AuditLogsPage({ data }) {
  const { rentals, inventory, customers } = data;
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 15;

  useEffect(() => { setCurrentPage(1); }, [search]);

  // Build synthetic audit log from real data
  const logs = [];
  rentals.forEach(r => {
    const pending = r.Status === "Pending Payment";
    const rejected = r.Status === "Rejected";
    logs.push({
      action: pending ? "Payment Pending" : rejected ? "Payment Rejected" : "Rental Created",
      detail: pending || rejected ? `${r.Item} requested by ${r.Customer}` : `${r.Item} rented to ${r.Customer}`,
      date: r.DateOut,
      type: pending || rejected ? "payment" : "rental"
    });
    if (r.ActualReturn) {
      logs.push({ action:"Rental Returned", detail:`${r.Item} returned by ${r.Customer}`, date: r.ActualReturn, type:"rental" });
    }
  });
  inventory.forEach(i => {
    if (Number(i.Archived) === 1) {
      logs.push({ action:"Equipment Archived", detail:`${i.ItemName} (${i.SerialNumber}) archived`, date: null, type:"inventory" });
    }
  });
  customers.forEach(c => {
    if (c.VerificationStatus === "Verified") {
      logs.push({ action:"Customer Verified", detail:`ID verified for ${c.FullName} (C-${String(c.CustomerID).padStart(3,'0')})`, date: null, type:"customer" });
    }
  });

  logs.sort((a,b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return new Date(b.date) - new Date(a.date);
  });

  const typeMeta = {
    rental:    { color:"#60A5FA", bg:"rgba(96,165,250,0.12)" },
    inventory: { color:"var(--amber)", bg:"rgba(255,180,84,0.12)" },
    customer:  { color:"#A78BFA", bg:"rgba(167,139,250,0.12)" },
    payment:   { color:"var(--green)", bg:"rgba(74,222,128,0.12)" },
    deposit:   { color:"var(--rose)", bg:"rgba(251,113,133,0.12)" },
  };

  const filtered = logs.filter(l =>
    !search || l.action.toLowerCase().includes(search.toLowerCase()) || l.detail.toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function exportCsv() {
    const headers = ["#", "Action", "Detail", "Timestamp", "Type"];
    const escape = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = filtered.map((l, i) => [
      filtered.length - i,
      l.action,
      l.detail,
      l.date ? new Date(l.date).toLocaleString("en-US",{month:"short",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—",
      l.type,
    ]);
    const csv = [headers, ...rows].map(row => row.map(escape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `snapvault-audit-logs-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:18, gap:12}}>
        <div style={{position:"relative", flex:1, maxWidth:380}}>
          <svg style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",width:15,height:15,color:"var(--muted)"}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search audit logs…"
            style={{...inputStyle, paddingLeft:36}}
          />
        </div>
        <div className="pill" style={{background:"none", border:"1px solid var(--amber)", color:"var(--amber)", fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:6}} onClick={exportCsv}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Export Logs
        </div>
      </div>
      <Frame>
        <table>
          <thead>
            <tr>
              <th style={{width:50}}>#</th>
              <th>Action</th>
              <th>Detail</th>
              <th>Timestamp</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 && (
              <tr><td colSpan="5" style={{color:"var(--muted)",textAlign:"center",padding:24}}>No logs found.</td></tr>
            )}
            {pageRows.map((l, i) => {
              const meta = typeMeta[l.type] || typeMeta.inventory;
              const rowIndex = (safePage - 1) * PAGE_SIZE + i;
              return (
                <tr key={rowIndex}>
                  <td className="mono-cell">{String(filtered.length - rowIndex).padStart(4,"0")}</td>
                  <td style={{fontWeight:600, fontSize:13}}>{l.action}</td>
                  <td style={{fontSize:13, color:"var(--muted)"}}>{l.detail}</td>
                  <td className="mono-cell" style={{whiteSpace:"nowrap"}}>
                    {l.date ? new Date(l.date).toLocaleString("en-US",{month:"short",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—"}
                  </td>
                  <td>
                    <span style={{display:"inline-block", padding:"3px 10px", borderRadius:100, fontSize:11.5, fontWeight:600, background:meta.bg, color:meta.color, textTransform:"capitalize"}}>
                      {l.type}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Frame>

      {totalPages > 1 && (
        <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:14, padding:"0 4px"}}>
          <span style={{fontSize:12, color:"var(--muted)", fontFamily:"'IBM Plex Mono',monospace"}}>
            {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} logs
          </span>
          <div style={{display:"flex", gap:6}}>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safePage === 1}
              style={{
                padding:"6px 13px",
                borderRadius:8,
                border:"1px solid var(--line)",
                background:"var(--card)",
                color: safePage === 1 ? "var(--muted)" : "var(--text)",
                cursor: safePage === 1 ? "default" : "pointer",
                fontSize:12,
                fontFamily:"'Inter',sans-serif",
              }}
            >
              ← Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .reduce((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push("...");
                acc.push(p);
                return acc;
              }, [])
              .map((p, idx) =>
                p === "..." ? (
                  <span key={`ellipsis-${idx}`} style={{ padding:"6px 4px", color:"var(--muted)", fontSize:12 }}>
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    style={{
                      padding:"6px 11px",
                      borderRadius:8,
                      border:"1px solid",
                      borderColor: p === safePage ? "var(--amber)" : "var(--line)",
                      background: p === safePage ? "var(--amber)" : "var(--card)",
                      color: p === safePage ? "#1A1320" : "var(--text)",
                      cursor:"pointer",
                      fontSize:12,
                      fontWeight: p === safePage ? 600 : 400,
                      fontFamily:"'Inter',sans-serif",
                    }}
                  >
                    {p}
                  </button>
                )
              )}

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              style={{
                padding:"6px 13px",
                borderRadius:8,
                border:"1px solid var(--line)",
                background:"var(--card)",
                color: safePage === totalPages ? "var(--muted)" : "var(--text)",
                cursor: safePage === totalPages ? "default" : "pointer",
                fontSize:12,
                fontFamily:"'Inter',sans-serif",
              }}
            >
              Next →
            </button>
          </div>
        </div>
      )}
    </>
  );
}


function PaymentsPage({ data }) {
  const [tab, setTab] = useState("Transactions");
  const [shop, setShop] = useState(null);
  const [qrFile, setQrFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef(null);

  // Load current shop payment settings
  const loadSettings = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("shop_payment.php", {
        cache: "no-store"
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to load settings."
        );
      }

      setShop(result.shop);

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  // Preview selected image
  useEffect(() => {
    if (!qrFile) {
      setPreview(null);
      return;
    }

    const url = URL.createObjectURL(qrFile);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [qrFile]);

  // Upload or replace QR code
  const uploadQR = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!qrFile) {
      setError("Please select a QR code image.");
      return;
    }

    if (!["image/jpeg", "image/png"].includes(qrFile.type)) {
      setError("Only JPG and PNG images are allowed.");
      return;
    }

    if (qrFile.size > 5 * 1024 * 1024) {
      setError("Maximum file size is 5 MB.");
      return;
    }

    setSaving(true);

    const body = new FormData();
    body.append("qrCode", qrFile);

    try {
      const response = await fetch("shop_payment.php", {
        method: "POST",
        body
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Upload failed.");
      }

      setShop(previous => ({
        ...previous,
        PaymentQRPath: result.PaymentQRPath
      }));

      setQrFile(null);

      if (fileInput.current) {
        fileInput.current.value = "";
      }

      setMessage(result.message);

    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Delete saved QR code
  const deleteQR = async () => {
    setConfirmDelete(false);
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("shop_payment.php", {
        method: "DELETE"
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Delete failed.");
      }

      setShop(previous => ({
        ...previous,
        PaymentQRPath: null
      }));

      setQrFile(null);

      if (fileInput.current) {
        fileInput.current.value = "";
      }

      setMessage(result.message);

    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const panelStyle = {
    background: "var(--card)",
    border: "1px solid var(--line)",
    borderRadius: 14,
    padding: 22
  };

  return (
    <>
      {/* Payment navigation tabs */}
      <div className="pill-row" style={{marginBottom:20}}>
        {["Transactions", "Payment Settings"].map(t => (
          <div
            key={t}
            className={`pill ${tab === t ? "on" : ""}`}
            onClick={() => setTab(t)}
          >
            {t}
          </div>
        ))}
      </div>

      {/* Transactions tab */}
      {tab === "Transactions" && <PaymentTransactions data={data} />}
      {/* Payment Settings tab */}
      {tab === "Payment Settings" && (
        <div style={{...panelStyle, maxWidth:520}}>

          <h2 style={{marginTop:0}}>
            Manage Payment QR Code
          </h2>

          <p style={{
            color:"var(--muted)",
            fontSize:13,
            lineHeight:1.6
          }}>
            Upload or replace the demonstration QR code
            displayed during customer checkout.
            Use simulated payments only.
          </p>

          {loading && <p>Loading settings...</p>}

          {shop && (
            <form onSubmit={uploadQR}>

              <FormField label="Shop Name">
                <input
                  style={inputStyle}
                  value={shop.ShopName}
                  readOnly
                />
              </FormField>

              <FormField label="Payment QR Code">

                <div style={{
                  minHeight:250,
                  border:"1px dashed var(--line)",
                  borderRadius:12,
                  display:"flex",
                  flexDirection:"column",
                  alignItems:"center",
                  justifyContent:"center",
                  padding:20,
                  marginBottom:14
                }}>

                  {preview || shop.PaymentQRPath ? (
                    <>
                      <img
                        src={preview || shop.PaymentQRPath}
                        alt="Shop demonstration QR code"
                        style={{
                          width:220,
                          maxWidth:"100%",
                          maxHeight:300,
                          objectFit:"contain",
                          borderRadius:8
                        }}
                      />

                      <div style={{marginTop:12}}>
                        <Chip tone={preview ? "amber" : "green"}>
                          {preview
                            ? "Unsaved Preview"
                            : "QR Code Configured"}
                        </Chip>
                      </div>
                    </>
                  ) : (
                    <div style={{
                      textAlign:"center",
                      color:"var(--muted)"
                    }}>
                      <div style={{
                        width:42,
                        margin:"0 auto 12px"
                      }}>
                        {icons.payments}
                      </div>

                      No QR code uploaded
                    </div>
                  )}

                </div>

                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg"
                  style={inputStyle}
                  disabled={saving}
                  onChange={e => {
                    setQrFile(e.target.files[0] || null);
                    setMessage("");
                    setError("");
                  }}
                />

                <p style={{
                  fontSize:11.5,
                  color:"var(--muted)"
                }}>
                  Accepted formats: JPG and PNG.
                  Maximum size: 5 MB.
                </p>

              </FormField>

              {/* Upload or replace button */}
              <button
                type="submit"
                style={{
                  ...buttonStyle,
                  opacity:saving || !qrFile ? 0.5 : 1
                }}
                disabled={saving || !qrFile}
              >
                {saving
                  ? "Processing..."
                  : shop.PaymentQRPath
                    ? "Replace QR Code"
                    : "Upload QR Code"}
              </button>

              {/* Cancel selected image */}
              {qrFile && (
                <button
                  type="button"
                  disabled={saving}
                  style={{
                    ...buttonStyle,
                    background:"var(--card-hover)",
                    color:"var(--text)",
                    border:"1px solid var(--line)"
                  }}
                  onClick={() => {
                    setQrFile(null);

                    if (fileInput.current) {
                      fileInput.current.value = "";
                    }

                    setError("");
                  }}
                >
                  Cancel Selection
                </button>
              )}

              {/* Delete existing QR code */}
              {shop.PaymentQRPath && (
                <button
                  type="button"
                  disabled={saving}
                  style={{
                    ...buttonStyle,
                    background:"transparent",
                    border:"1px solid var(--rose)",
                    color:"var(--rose)",
                    marginTop:10
                  }}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete QR Code
                </button>
              )}

            </form>
          )}

          {error && (
            <p role="alert" style={{
              color:"var(--rose)",
              fontSize:13,
              marginTop:14
            }}>
              {error}
            </p>
          )}

          {message && (
            <p role="status" style={{
              color:"var(--green)",
              fontSize:13,
              marginTop:14
            }}>
              {message}
            </p>
          )}

        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete Payment QR Code"
          message="Are you sure you want to remove the shop's payment QR code?"
          confirmLabel="Delete QR Code"
          confirmTone="rose"
          onConfirm={deleteQR}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

    </>
  );
}

function PaymentTransactions({ data }) {
    const [payments, setPayments] = useState([]);
    const [receiptError, setReceiptError] = useState(false);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [filter, setFilter] = useState("All");
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);

    async function loadPayments() {
        setLoading(true);
        setError("");

        try {
            const response = await fetch(
                "payments.php?action=list",
                { cache: "no-store" }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Unable to load payments.");
            }

            setPayments(Array.isArray(result.payments) ? result.payments : []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadPayments();
    }, []);

    async function processPayment(action) {
        if (saving || !selected) return;

        if (action === "reject" && !reason.trim()) {
            setError("Please enter a rejection reason.");
            return;
        }

        setSaving(true);
        setError("");
        setMessage("");

        try {
            const tokenResponse = await fetch(
                "payments.php?action=token",
                { cache: "no-store" }
            );

            const tokenData = await tokenResponse.json();

            if (!tokenResponse.ok || !tokenData.success) {
                throw new Error("Unable to initialize request.");
            }

            const body = new FormData();

            body.append("action", action);
            body.append("csrf_token", tokenData.token);
            body.append("payment_id", selected.PaymentID);
            body.append("reason", reason.trim());

            const response = await fetch("payments.php", {
                method: "POST",
                body
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Request failed.");
            }

            setSelected(null);
            setReason("");
            setMessage(result.message);

            await loadPayments();

            if (data?.refetch) data.refetch();

        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    const money = value =>
        "₱" + Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

    const rows = payments.filter(p =>
        filter === "All" || p.PaymentStatus === filter
    );

    const tone = status =>
        status === "Verified" ? "green" :
        status === "Rejected" ? "rose" : "amber";

    return (
        <>
            <div className="cards-grid" style={{marginBottom:22}}>
                {["Pending", "Verified", "Rejected"].map(status => (
                    <div className="stat-card" key={status}>
                        <div className="lab">{status} Payments</div>
                        <div className="num" style={{
                            color: `var(--${tone(status)})`
                        }}>
                            {payments.filter(
                                p => p.PaymentStatus === status
                            ).length}
                        </div>
                    </div>
                ))}
            </div>

            <div className="section-head">
                <h2>Payment Transactions</h2>
                <button
                    style={{...buttonStyle, width:"auto", padding:"8px 16px"}}
                    onClick={loadPayments}
                    disabled={loading}
                >
                    Refresh
                </button>
            </div>

            <div className="pill-row" style={{marginBottom:16}}>
                {["All", "Pending", "Verified", "Rejected"].map(s => (
                    <div
                        key={s}
                        className={`pill ${filter === s ? "on" : ""}`}
                        onClick={() => setFilter(s)}
                    >
                        {s}
                    </div>
                ))}
            </div>

            {message && (
                <p style={{color:"var(--green)"}}>{message}</p>
            )}

            {error && !selected && (
                <p style={{color:"var(--rose)"}}>{error}</p>
            )}

            <Frame>
                <table>
                    <thead>
                        <tr>
                            <th>Payment ID</th>
                            <th>Rental ID</th>
                            <th>Customer</th>
                            <th>Rental Fee</th>
                            <th>Deposit</th>
                            <th>Total</th>
                            <th>Reference</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading && (
                            <tr>
                                <td colSpan="9" style={{textAlign:"center",padding:24}}>
                                    Loading payments...
                                </td>
                            </tr>
                        )}

                        {!loading && rows.length === 0 && (
                            <tr>
                                <td colSpan="9" style={{textAlign:"center",padding:24}}>
                                    No payment transactions found.
                                </td>
                            </tr>
                        )}

                        {!loading && rows.map(p => (
                            <tr key={p.PaymentID}>
                                <td>PAY-{p.PaymentID}</td>
                                <td>RNT-{p.RentalID}</td>
                                <td>{p.Customer}</td>
                                <td>{money(p.RentalAmount)}</td>
                                <td>{money(p.DepositAmount)}</td>
                                <td>{money(p.TotalAmount)}</td>
                                <td>{p.ReferenceNumber}</td>
                                <td>
                                    <Chip tone={tone(p.PaymentStatus)}>
                                        {p.PaymentStatus}
                                    </Chip>
                                </td>
                                <td>
                                    <button
                                        style={{
                                            ...buttonStyle,
                                            width:"auto",
                                            padding:"6px 12px",
                                            marginTop:0
                                        }}
                                        onClick={() => {
                                            setReceiptError(false);
                                            setSelected(p);
                                            setReason("");
                                            setError("");
                                        }}
                                    >
                                        View
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Frame>

            {selected && (
                <Modal
                    title={`Payment PAY-${selected.PaymentID}`}
                    width={560}
                    onClose={() => {
                        if (!saving) {
                            setSelected(null);
                            setError("");
                        }
                    }}
                >
                    <p>Customer: {selected.Customer}</p>
                    <p>Rental: RNT-{selected.RentalID}</p>
                    <p>Rental Fee: {money(selected.RentalAmount)}</p>
                    <p>Refundable Deposit: {money(selected.DepositAmount)}</p>

                    <h2 style={{color:"var(--amber)"}}>
                        Total: {money(selected.TotalAmount)}
                    </h2>

                    <p>Reference: {selected.ReferenceNumber}</p>

                    <Chip tone={tone(selected.PaymentStatus)}>
                        {selected.PaymentStatus}
                    </Chip>

                    <h3 style={{marginTop:20}}>Proof of Payment</h3>

                    {receiptError ? (
                        <p style={{color:"var(--rose)"}}>Payment receipt unavailable.</p>
                    ) : <img
                        onError={() => setReceiptError(true)}
                        src={`payments.php?action=proof&id=${selected.PaymentID}`}
                        alt="Uploaded proof of payment"
                        style={{
                            width:"100%",
                            maxHeight:350,
                            objectFit:"contain",
                            borderRadius:10,
                            border:"1px solid var(--line)"
                        }}
                    />}

                    {selected.RejectionReason && (
                        <p style={{color:"var(--rose)"}}>
                            Reason: {selected.RejectionReason}
                        </p>
                    )}

                    {selected.PaymentStatus === "Pending" && (
                        <>
                            <p style={{fontSize:12,color:"var(--muted)"}}>
                                Demonstration payments only.
                            </p>

                            <FormField label="Rejection Reason (if rejecting)">
                                <textarea
                                    style={inputStyle}
                                    value={reason}
                                    maxLength={255}
                                    onChange={e => setReason(e.target.value)}
                                    placeholder="Enter rejection reason"
                                />
                            </FormField>

                            <div style={{display:"flex",gap:10}}>
                                <button
                                    disabled={saving}
                                    style={{
                                        ...buttonStyle,
                                        background:"var(--rose)",
                                        color:"#fff"
                                    }}
                                    onClick={() => processPayment("reject")}
                                >
                                    Reject Payment
                                </button>

                                <button
                                    disabled={saving}
                                    style={{
                                        ...buttonStyle,
                                        background:"var(--green)",
                                        color:"#fff"
                                    }}
                                    onClick={() => {
                                        if (window.confirm("Verify this simulated payment?")) {
                                            processPayment("verify");
                                        }
                                    }}
                                >
                                    {saving ? "Processing..." : "Approve Payment"}
                                </button>
                            </div>
                        </>
                    )}

                    {error && (
                        <p style={{color:"var(--rose)"}}>{error}</p>
                    )}
                </Modal>
            )}
        </>
    );
}

