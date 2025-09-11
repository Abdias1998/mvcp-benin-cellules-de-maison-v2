import React, { useState, useMemo, useEffect } from 'react';
// FIX: Changed to namespace import to fix module resolution errors.
import * as ReactRouterDom from 'react-router-dom';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell 
} from 'recharts';
import * as XLSX from 'xlsx';
import { User, Report, UserRole } from '../types.ts';
import { api } from '../services/api.ts';
import { UsersIcon, ChartBarIcon, CheckCircleIcon, FileDownloadIcon, SpinnerIcon, AlertTriangleIcon, RefreshIcon, TrashIcon } from './icons.tsx';
import ReportDetailModal from './ReportDetailModal.tsx';
import { useToast } from '../contexts/ToastContext.tsx';
import { REGIONS } from '../constants.ts';

const ITEMS_PER_PAGE = 10;
const getInitialDateRange = () => {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);
    return {
        start: startDate.toISOString().split('T')[0],
        end: endDate.toISOString().split('T')[0]
    };
};


// --- SUB-COMPONENTS for better structure ---

const StatCard: React.FC<{ title: string; value: string | number; icon: React.ReactNode; onClick?: () => void; }> = ({ title, value, icon, onClick }) => (
  <div className={`bg-white p-6 rounded-xl shadow-md flex items-center space-x-4 ${onClick ? 'cursor-pointer hover:shadow-lg hover:scale-105 transition-transform duration-200' : ''}`} onClick={onClick}>
    <div className="bg-blue-100 p-3 rounded-full">
      {icon}
    </div>
    <div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
    </div>
  </div>
);

const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        return (
            <div className="p-2 bg-white border rounded shadow-lg text-sm">
                <p className="font-bold">Semaine du {label}</p>
                {payload.map((pld: any, index: number) => (
                    <p key={index} style={{ color: pld.color }}>{`${pld.name}: ${pld.value}`}</p>
                ))}
            </div>
        );
    }
    return null;
};

const Pagination: React.FC<{ currentPage: number, totalItems: number, onPageChange: (page: number) => void }> = ({ currentPage, totalItems, onPageChange }) => {
    const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
    if (totalPages <= 1) return null;

    return (
        <div className="flex justify-between items-center mt-4 text-sm">
            <button onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50 hover:bg-gray-300">Précédent</button>
            <span>Page {currentPage} sur {totalPages}</span>
            <button onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50 hover:bg-gray-300">Suivant</button>
        </div>
    );
};

const EmptyState: React.FC<{ onReset: () => void }> = ({ onReset }) => (
    <div className="text-center bg-white p-12 rounded-xl shadow-md">
        <ChartBarIcon className="mx-auto h-16 w-16 text-gray-300" />
        <h3 className="mt-4 text-xl font-semibold text-gray-800">Aucune donnée à afficher</h3>
        <p className="mt-2 text-sm text-gray-500">
            Il n'y a aucun rapport pour la période ou le filtre sélectionné.
        </p>
        <div className="mt-6">
            <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
                <RefreshIcon className="-ml-1 mr-2 h-5 w-5" />
                Réinitialiser les filtres
            </button>
        </div>
    </div>
);

const DEMOGRAPHICS_COLORS = ['#3B82F6', '#60A5FA', '#93C5FD'];

// --- MAIN DASHBOARD COMPONENT ---

const Dashboard: React.FC<{ user: User }> = ({ user }) => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const { showToast } = useToast();
  
  // FIX: Use namespace import for react-router-dom hooks.
  const location = ReactRouterDom.useLocation();
  const navigate = ReactRouterDom.useNavigate();
  const queryParams = new URLSearchParams(location.search);
  
  // Directly use the query parameter for filtering, defaulting to null if not present
  const regionFilter = queryParams.get('region');

  const [reportsSearch, setReportsSearch] = useState('');
  const [newMembersSearch, setNewMembersSearch] = useState('');
  const [reportsPage, setReportsPage] = useState(1);
  const [newMembersPage, setNewMembersPage] = useState(1);

  const initialDateRange = useMemo(() => getInitialDateRange(), []);
  
  const [dateRange, setDateRange] = useState(initialDateRange);
  
  useEffect(() => {
    const fetchReports = async () => {
      try {
        setLoading(true);
        setError(null);
        // We fetch all reports the user is allowed to see. Filtering happens on the client-side.
        const fetchedReports = await api.getReports(user, dateRange);
        setReports(fetchedReports);
      } catch (err: any) {
        setError(`Erreur lors de la récupération des rapports. ${err.code === 'failed-precondition' ? 'Un index Firestore est probablement requis. Veuillez vérifier la console Firebase pour créer l\'index manquant.' : err.message}`);
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, [user, dateRange]);

  const handleDeleteReport = async (reportId: string) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer ce rapport ? Cette action est irréversible.')) {
        try {
            await api.deleteReport(reportId);
            setReports(prevReports => prevReports.filter(report => report.id !== reportId));
            showToast('Rapport supprimé avec succès.', 'success');
            if (selectedReport?.id === reportId) {
                setSelectedReport(null);
            }
        } catch (error: any) {
            showToast(`Erreur lors de la suppression du rapport: ${error.message}`, 'error');
            console.error(error);
        }
    }
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setDateRange(prev => ({...prev, [e.target.name]: e.target.value }));
  };
  
  const handleRegionFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedRegion = e.target.value;
    // Reset page numbers on filter change
    setReportsPage(1);
    setNewMembersPage(1);
    if (selectedRegion === 'all') {
        navigate('/admin', { replace: true });
    } else {
        navigate(`/admin?region=${encodeURIComponent(selectedRegion)}`, { replace: true });
    }
  };

  const handleRegionClick = (data: any) => {
    if (user.role === UserRole.NATIONAL_COORDINATOR && data && data.activePayload && data.activePayload[0]) {
        const region = data.activePayload[0].payload.name;
        navigate(`/admin?region=${encodeURIComponent(region)}`);
    }
  };

  const clearRegionFilter = () => {
    navigate('/admin', { replace: true });
  };
  
  const handleResetFilters = () => {
    setDateRange(initialDateRange);
    setReportsSearch('');
    setNewMembersSearch('');
    setReportsPage(1);
    setNewMembersPage(1);
    navigate('/admin', { replace: true });
  };

  const isFilterActive = useMemo(() => {
    const isDateChanged = dateRange.start !== initialDateRange.start || dateRange.end !== initialDateRange.end;
    const isSearchActive = reportsSearch !== '' || newMembersSearch !== '';
    const isRegionFiltered = !!regionFilter;
    return isDateChanged || isSearchActive || isRegionFiltered;
  }, [dateRange, reportsSearch, newMembersSearch, regionFilter, initialDateRange]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // --- DERIVED DATA & FILTERS ---
  const reportsToAnalyze = useMemo(() => {
    return regionFilter ? reports.filter(r => r.region === regionFilter) : reports;
  }, [reports, regionFilter]);
  
  const stats = useMemo(() => {
    if (reportsToAnalyze.length === 0) return { totalReports: 0, avgAttendance: 0, totalMembers: 0, newMembers: 0, totalVisits: 0 };
    
    const totalReports = reportsToAnalyze.length;
    const totalAttendees = reportsToAnalyze.reduce((acc, r) => acc + r.attendees, 0);
    const avgAttendance = totalReports > 0 ? Math.round(totalAttendees / totalReports) : 0;
    const newMembers = reportsToAnalyze.reduce((acc, r) => acc + r.invitedPeople.length, 0);
    const totalVisits = reportsToAnalyze.reduce((acc, r) => acc + r.visitsMade.length, 0);
    
    // Sum of latest registered members per cell to avoid double counting
    const latestReportsByCell = new Map<string, Report>();
    reportsToAnalyze.forEach(r => {
        const key = `${r.region}-${r.group}-${r.district}-${r.cellName}`;
        if (!latestReportsByCell.has(key) || new Date(r.cellDate) > new Date(latestReportsByCell.get(key)!.cellDate)) {
            latestReportsByCell.set(key, r);
        }
    });

    const totalMembers = Array.from(latestReportsByCell.values()).reduce((acc, r) => acc + r.registeredMen + r.registeredWomen + r.registeredChildren, 0);

    return { totalReports, avgAttendance, totalMembers, newMembers, totalVisits };
  }, [reportsToAnalyze]);

  const demographicsData = useMemo(() => {
    // To get accurate demographics, we should only count the latest report from each unique cell
    const latestReportsByCell = new Map<string, Report>();
    reportsToAnalyze.forEach(r => {
        const key = `${r.region}-${r.group}-${r.district}-${r.cellName}`;
         if (!latestReportsByCell.has(key) || new Date(r.cellDate) > new Date(latestReportsByCell.get(key)!.cellDate)) {
            latestReportsByCell.set(key, r);
        }
    });
    
    const totals = Array.from(latestReportsByCell.values()).reduce((acc, r) => {
        acc.men += r.registeredMen;
        acc.women += r.registeredWomen;
        acc.children += r.registeredChildren;
        return acc;
    }, { men: 0, women: 0, children: 0 });

    return [
        { name: 'Hommes', value: totals.men },
        { name: 'Femmes', value: totals.women },
        { name: 'Enfants', value: totals.children },
    ].filter(d => d.value > 0);
  }, [reportsToAnalyze]);

  const groupDataByWeek = (keyExtractor: (r: Report) => number) => {
    const sortedReports = [...reportsToAnalyze].sort((a,b) => new Date(a.cellDate).getTime() - new Date(b.cellDate).getTime());
    const grouped: { [weekStart: string]: { value: number; count: number } } = {};
    
    sortedReports.forEach(r => {
        const date = new Date(r.cellDate);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1); // get Monday
        const monday = new Date(date.setDate(diff));
        monday.setHours(0, 0, 0, 0); // Normalize to the start of the day
        const weekKey = monday.toISOString().split('T')[0];

        if (!grouped[weekKey]) {
            grouped[weekKey] = { value: 0, count: 0 };
        }
        grouped[weekKey].value += keyExtractor(r);
        grouped[weekKey].count += 1;
    });

    return Object.entries(grouped).map(([weekKey, values]) => {
        const weekDate = new Date(weekKey);
        return { 
            label: weekDate.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit'}), 
            ...values 
        };
    });
  };

  const attendanceOverTimeData = useMemo(() => {
    const data = groupDataByWeek(r => r.totalPresent);
    return data.map(d => ({ date: d.label, "Présence totale": d.value }));
  }, [reportsToAnalyze]);

  const visitsOverTimeData = useMemo(() => {
    const data = groupDataByWeek(r => r.visitsMade.length);
    return data.map(d => ({ date: d.label, "Visites effectuées": d.value }));
  }, [reportsToAnalyze]);
  
  const programParticipationData = useMemo(() => {
    const totals = reportsToAnalyze.reduce((acc, r) => {
        acc.bibleStudy += r.bibleStudy;
        acc.miracleHour += r.miracleHour;
        acc.sundayService += r.sundayServiceAttendance;
        return acc;
    }, { bibleStudy: 0, miracleHour: 0, sundayService: 0 });
    
    return [
        { name: 'Étude Biblique', Participation: totals.bibleStudy },
        { name: 'Heure de Miracle', Participation: totals.miracleHour },
        { name: 'Culte Dominical', Participation: totals.sundayService },
    ].filter(d => d.Participation > 0);
  }, [reportsToAnalyze]);

  const poignantTestimonies = useMemo(() => {
    return reportsToAnalyze
        .filter(r => r.poignantTestimony && r.poignantTestimony.trim() !== '')
        .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [reportsToAnalyze]);
  
  const paginatedReports = useMemo(() => {
    const filtered = reportsToAnalyze.filter(r => !reportsSearch || 
        r.leaderName.toLowerCase().includes(reportsSearch.toLowerCase()) || 
        r.cellName.toLowerCase().includes(reportsSearch.toLowerCase()) || 
        r.region.toLowerCase().includes(reportsSearch.toLowerCase()) ||
        r.group.toLowerCase().includes(reportsSearch.toLowerCase()) ||
        r.district.toLowerCase().includes(reportsSearch.toLowerCase())
    );
    return filtered.slice((reportsPage - 1) * ITEMS_PER_PAGE, reportsPage * ITEMS_PER_PAGE);
  }, [reportsToAnalyze, reportsSearch, reportsPage]);
  
  const totalFilteredReports = useMemo(() => {
     return reportsToAnalyze.filter(r => !reportsSearch || 
        r.leaderName.toLowerCase().includes(reportsSearch.toLowerCase()) || 
        r.cellName.toLowerCase().includes(reportsSearch.toLowerCase()) || 
        r.region.toLowerCase().includes(reportsSearch.toLowerCase()) ||
        r.group.toLowerCase().includes(reportsSearch.toLowerCase()) ||
        r.district.toLowerCase().includes(reportsSearch.toLowerCase())
    ).length;
  }, [reportsToAnalyze, reportsSearch]);

  const paginatedNewMembers = useMemo(() => {
    const allNewMembers = reportsToAnalyze.flatMap(report => 
      report.invitedPeople.map(person => ({ ...person, region: report.region, cellDate: report.cellDate, leaderName: report.leaderName }))
    ).sort((a, b) => new Date(b.cellDate).getTime() - new Date(a.cellDate).getTime());

    const filtered = allNewMembers.filter(p => !newMembersSearch || p.name.toLowerCase().includes(newMembersSearch.toLowerCase()) || p.leaderName.toLowerCase().includes(newMembersSearch.toLowerCase()) || p.region.toLowerCase().includes(newMembersSearch.toLowerCase()));
    return filtered.slice((newMembersPage - 1) * ITEMS_PER_PAGE, newMembersPage * ITEMS_PER_PAGE);
  }, [reportsToAnalyze, newMembersSearch, newMembersPage]);
  
  const totalFilteredNewMembers = useMemo(() => {
    const allNewMembers = reportsToAnalyze.flatMap(report => 
      report.invitedPeople.map(person => ({ ...person, region: report.region, cellDate: report.cellDate, leaderName: report.leaderName }))
    );
    return allNewMembers.filter(p => !newMembersSearch || p.name.toLowerCase().includes(newMembersSearch.toLowerCase()) || p.leaderName.toLowerCase().includes(newMembersSearch.toLowerCase()) || p.region.toLowerCase().includes(newMembersSearch.toLowerCase())).length;
  }, [reportsToAnalyze, newMembersSearch]);
  
  const attendanceByRegionData = useMemo(() => {
    if (user.role !== UserRole.NATIONAL_COORDINATOR) return [];
    
    // Use all reports for the national coordinator view, not the filtered ones
    const regionalData: { [key: string]: { attendees: number, reportsCount: number } } = {};
    
    reports.forEach(report => {
        if (!regionalData[report.region]) {
          regionalData[report.region] = { attendees: 0, reportsCount: 0 };
        }
        regionalData[report.region].attendees += report.totalPresent;
        regionalData[report.region].reportsCount += 1;
    });

    return Object.entries(regionalData).map(([name, data]) => ({
      name, 'Présence moyenne': Math.round(data.attendees / data.reportsCount),
    })).sort((a,b) => b['Présence moyenne'] - a['Présence moyenne']);
  }, [reports, user.role]);

  const handleExport = () => {
    if (reports.length === 0) return;
    const reportsSheetData = reportsToAnalyze.map(r => ({ 
        "Date de la cellule": new Date(r.cellDate).toLocaleDateString('fr-FR'), 
        "Région": r.region, 
        "Groupe": r.group,
        "District": r.district,
        "Nom Cellule": r.cellName,
        "Catégorie": r.cellCategory,
        "Responsable": r.leaderName, 
        "Contact Responsable": r.leaderContact, 
        "Inscrits Hommes": r.registeredMen,
        "Inscrits Femmes": r.registeredWomen,
        "Inscrits Enfants": r.registeredChildren,
        "Total Inscrits": r.registeredMen + r.registeredWomen + r.registeredChildren,
        "Présents": r.attendees, 
        "Absents": r.absentees, 
        "Total Présents Jour": r.totalPresent, 
        "Nouveaux Invités (nombre)": r.invitedPeople.length, 
        "Programme des visites": r.visitSchedule, 
        "Visites Effectuées (nombre)": r.visitsMade.length,
        "Part. Étude Biblique": r.bibleStudy, 
        "Part. Heure Miracle": r.miracleHour, 
        "Part. Culte Dominical": r.sundayServiceAttendance, 
        "Sortie d'évangélisation": r.evangelismOuting, 
        "Témoignage Poignant": r.poignantTestimony,
        "Message": r.message, 
        "Date de soumission": new Date(r.submittedAt).toLocaleString('fr-FR'), 
    }));
    const newMembersSheetData = paginatedNewMembers.map(p => ({ "Nom de l'invité": p.name, "Contact": p.contact, "Adresse": p.address, "Date de la rencontre": new Date(p.cellDate).toLocaleDateString('fr-FR'), "Responsable Cellule": p.leaderName, "Région": p.region, }));
    const visitsSheetData = reportsToAnalyze.flatMap(r => r.visitsMade.map(v => ({ "Personne visitée": v.name, "Sujet": v.subject, "Besoin exprimé": v.need, "Date de la cellule": new Date(r.cellDate).toLocaleDateString('fr-FR'), "Responsable Cellule": r.leaderName, "Région": r.region, })) );
    const wsReports = XLSX.utils.json_to_sheet(reportsSheetData);
    const wsNewMembers = XLSX.utils.json_to_sheet(newMembersSheetData);
    const wsVisits = XLSX.utils.json_to_sheet(visitsSheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsReports, "Rapports");
    if (newMembersSheetData.length > 0) XLSX.utils.book_append_sheet(wb, wsNewMembers, "Nouveaux Invités");
    if (visitsSheetData.length > 0) XLSX.utils.book_append_sheet(wb, wsVisits, "Visites Effectuées");
    const fileName = `Export_Rapports_MVCP_${dateRange.start}_au_${dateRange.end}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };
  
  const getDashboardTitle = () => {
    let title = "Tableau de bord";
    if (user.role === UserRole.REGIONAL_PASTOR) return `${title} - Région ${user.region}`;
    if (user.role === UserRole.GROUP_PASTOR) return `${title} - Groupe ${user.group} (Région ${user.region})`;
    if (user.role === UserRole.DISTRICT_PASTOR) return `${title} - District ${user.district}`;
    if (regionFilter) return `${title} - Région ${regionFilter}`;
    return title;
  };

  const renderDashboardContent = () => {
    if (!loading && reports.length === 0 && !error) {
        return <EmptyState onReset={handleResetFilters} />;
    }

    return (
        <div className="space-y-8">
             {regionFilter && user.role === UserRole.NATIONAL_COORDINATOR && (
                <div className="bg-blue-50 p-3 rounded-lg flex justify-between items-center text-blue-800 animate-fade-in">
                    <span>Filtre activé pour la région : <strong className="font-semibold">{regionFilter}</strong></span>
                    <button onClick={clearRegionFilter} className="text-sm font-semibold hover:underline">Effacer le filtre</button>
                </div>
            )}
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                <StatCard title="Rapports Soumis" value={stats.totalReports} icon={<ChartBarIcon className="h-8 w-8 text-blue-600"/>} onClick={() => scrollTo('reports-list')} />
                <StatCard title="Membres Inscrits" value={stats.totalMembers} icon={<UsersIcon className="h-8 w-8 text-blue-600"/>} />
                <StatCard title="Présence Moyenne" value={stats.avgAttendance} icon={<CheckCircleIcon className="h-8 w-8 text-blue-600"/>} />
                <StatCard title="Nouveaux Invités" value={stats.newMembers} icon={<UsersIcon className="h-8 w-8 text-blue-600"/>} onClick={() => scrollTo('new-members-list')} />
                <StatCard title="Visites Effectuées" value={stats.totalVisits} icon={<CheckCircleIcon className="h-8 w-8 text-blue-600"/>} />
            </div>
            
             {user.role === UserRole.NATIONAL_COORDINATOR && (
                <div className="bg-white p-6 rounded-xl shadow-md">
                    <h3 className="font-semibold text-gray-700 mb-4">Présence moyenne par Région</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={attendanceByRegionData} onClick={handleRegionClick} className="cursor-pointer">
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" angle={-15} textAnchor="end" height={50} interval={0} />
                            <YAxis />
                            <Tooltip content={<CustomTooltip />} />
                            <Legend />
                            <Bar dataKey="Présence moyenne" fill="#3B82F6" />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-md">
                    <h3 className="font-semibold text-gray-700 mb-4">Évolution hebdomadaire de la participation</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={attendanceOverTimeData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis />
                            <Tooltip content={<CustomTooltip />} />
                            <Legend />
                            <Line type="monotone" dataKey="Présence totale" stroke="#3B82F6" strokeWidth={2} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-md">
                    <h3 className="font-semibold text-gray-700 mb-4">Répartition des membres</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie data={demographicsData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={40} label>
                                {demographicsData.map((entry, index) => <Cell key={`cell-${index}`} fill={DEMOGRAPHICS_COLORS[index % DEMOGRAPHICS_COLORS.length]} />)}
                            </Pie>
                            <Tooltip />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-md">
                    <h3 className="font-semibold text-gray-700 mb-4">Participation aux Programmes</h3>
                    <ResponsiveContainer width="100%" height={300}>
                         <BarChart data={programParticipationData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" />
                            <YAxis />
                            <Tooltip content={<CustomTooltip />} />
                            <Bar dataKey="Participation" fill="#3B82F6" />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
                 <div className="bg-white p-6 rounded-xl shadow-md">
                    <h3 className="font-semibold text-gray-700 mb-4">Évolution hebdomadaire des visites</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={visitsOverTimeData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis />
                            <Tooltip content={<CustomTooltip />} />
                            <Line type="monotone" dataKey="Visites effectuées" stroke="#10B981" strokeWidth={2} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>

             {poignantTestimonies.length > 0 && (
                <div className="bg-white p-6 rounded-xl shadow-md" id="testimonies-list">
                    <h3 className="font-semibold text-gray-700 mb-4">Témoignages Poignants</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-96 overflow-y-auto pr-2">
                        {poignantTestimonies.map(r => (
                            <div key={r.id} className="p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded-r-lg">
                                <p className="text-sm text-gray-800 italic">"{r.poignantTestimony}"</p>
                                <p className="text-right text-xs font-semibold text-gray-600 mt-2">- {r.leaderName}, {r.cellName} ({r.region})</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            
            <div className="bg-white p-6 rounded-xl shadow-md" id="reports-list">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-semibold text-gray-700">Rapports Récents</h3>
                    <input type="text" placeholder="Rechercher..." value={reportsSearch} onChange={e => setReportsSearch(e.target.value)} className="p-2 border rounded-md w-64"/>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-gray-600">
                         <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                            <tr>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Cellule</th>
                                {user.role === UserRole.NATIONAL_COORDINATOR && !regionFilter && <th className="px-4 py-3">Région</th>}
                                <th className="px-4 py-3">Présents</th>
                                <th className="px-4 py-3 text-center">Nouveaux</th>
                                <th className="px-4 py-3"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginatedReports.map(r => (
                                <tr key={r.id} className="bg-white border-b hover:bg-gray-50">
                                    <td className="px-4 py-3">{new Date(r.cellDate).toLocaleDateString('fr-FR')}</td>
                                    <td className="px-4 py-3 font-medium text-gray-900">{r.cellName} <span className="text-gray-500">({r.leaderName})</span></td>
                                    {user.role === UserRole.NATIONAL_COORDINATOR && !regionFilter && <td className="px-4 py-3">{r.region}</td>}
                                    <td className="px-4 py-3">{r.attendees} / {r.registeredMen + r.registeredWomen + r.registeredChildren}</td>
                                    <td className="px-4 py-3 text-center">{r.invitedPeople.length}</td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex items-center justify-end space-x-2">
                                            <button onClick={() => setSelectedReport(r)} className="text-blue-600 hover:underline text-xs font-medium">Détails</button>
                                            <button onClick={() => handleDeleteReport(r.id)} className="text-red-600 hover:text-red-800 p-1 rounded-full hover:bg-red-100 transition-colors" aria-label="Supprimer le rapport">
                                                <TrashIcon className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Pagination currentPage={reportsPage} totalItems={totalFilteredReports} onPageChange={setReportsPage} />
            </div>

            <div className="bg-white p-6 rounded-xl shadow-md" id="new-members-list">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-semibold text-gray-700">Nouveaux Invités</h3>
                    <input type="text" placeholder="Rechercher..." value={newMembersSearch} onChange={e => setNewMembersSearch(e.target.value)} className="p-2 border rounded-md w-64"/>
                </div>
                 <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-gray-600">
                         <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                            <tr>
                                <th className="px-4 py-3">Nom</th>
                                <th className="px-4 py-3">Contact</th>
                                <th className="px-4 py-3">Cellule (Responsable)</th>
                                {user.role === UserRole.NATIONAL_COORDINATOR && !regionFilter && <th className="px-4 py-3">Région</th>}
                                <th className="px-4 py-3">Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginatedNewMembers.map(p => (
                                <tr key={p.id} className="bg-white border-b hover:bg-gray-50">
                                    <td className="px-4 py-3 font-medium text-gray-900">{p.name}</td>
                                    <td className="px-4 py-3">{p.contact}</td>
                                    <td className="px-4 py-3">{p.leaderName}</td>
                                    {user.role === UserRole.NATIONAL_COORDINATOR && !regionFilter && <td className="px-4 py-3">{p.region}</td>}
                                    <td className="px-4 py-3">{new Date(p.cellDate).toLocaleDateString('fr-FR')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Pagination currentPage={newMembersPage} totalItems={totalFilteredNewMembers} onPageChange={setNewMembersPage} />
            </div>
        </div>
    );
  };
  
  return (
    <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-800">{getDashboardTitle()}</h1>
        
        <div className="bg-white p-4 rounded-xl shadow-md flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
                <label htmlFor="start" className="text-sm font-medium text-gray-700 mr-2">Du</label>
                <input type="date" name="start" id="start" value={dateRange.start} onChange={handleDateChange} className="p-2 border rounded-md text-sm" />
            </div>
            <div>
                <label htmlFor="end" className="text-sm font-medium text-gray-700 mr-2">Au</label>
                <input type="date" name="end" id="end" value={dateRange.end} onChange={handleDateChange} className="p-2 border rounded-md text-sm" />
            </div>
            {user.role === UserRole.NATIONAL_COORDINATOR && (
                <div>
                    <label htmlFor="region-filter" className="text-sm font-medium text-gray-700 mr-2">Région</label>
                    <select
                        id="region-filter"
                        name="region-filter"
                        className="p-2 border rounded-md text-sm bg-white focus:ring-blue-500 focus:border-blue-500"
                        value={regionFilter || 'all'}
                        onChange={handleRegionFilterChange}
                    >
                        <option value="all">Toutes les régions</option>
                        {REGIONS.map(region => (
                            <option key={region} value={region}>{region}</option>
                        ))}
                    </select>
                </div>
            )}
            {isFilterActive && (
              <button onClick={handleResetFilters} className="flex items-center space-x-2 text-sm text-gray-600 hover:text-gray-900 font-medium p-2 rounded-md hover:bg-gray-100 transition-colors">
                  <RefreshIcon className="h-4 w-4"/>
                  <span>Réinitialiser</span>
              </button>
            )}
          </div>
          <button onClick={handleExport} disabled={reports.length === 0} className="flex items-center space-x-2 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg disabled:bg-green-300 disabled:cursor-not-allowed">
              <FileDownloadIcon className="h-5 w-5"/>
              <span>Exporter (XLSX)</span>
          </button>
        </div>

        {loading ? (
            <div className="flex justify-center p-20"><SpinnerIcon className="h-12 w-12 text-blue-600"/></div>
        ) : error ? (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded-md shadow">
                <h3 className="font-bold">Une erreur est survenue</h3>
                <p>{error}</p>
            </div>
        ) : (
            renderDashboardContent()
        )}

        {selectedReport && <ReportDetailModal report={selectedReport} onClose={() => setSelectedReport(null)} onDelete={handleDeleteReport} />}
    </div>
  );
};

export default Dashboard;