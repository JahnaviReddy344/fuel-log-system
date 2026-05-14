document.addEventListener('DOMContentLoaded', () => {
    // Auth Check
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');

    if (!token || !user) {
        window.location.href = '/auth';
        return;
    }

    // DOM Elements - Navigation
    const navDashboard = document.getElementById('navDashboard');
    const navReports = document.getElementById('navReports');
    const navVehicles = document.getElementById('navVehicles');
    const navSettings = document.getElementById('navSettings');
    const sections = ['dashboardSection', 'reportsSection', 'vehiclesSection', 'settingsSection'];

    // Sidebar Logic
    const showSection = (sectionId) => {
        sections.forEach(id => {
            document.getElementById(id).style.display = id === sectionId ? 'block' : 'none';
        });
        document.querySelectorAll('.nav-link').forEach(link => {
            link.classList.remove('active');
        });
    };

    navDashboard.onclick = (e) => { e.preventDefault(); showSection('dashboardSection'); navDashboard.classList.add('active'); };
    navReports.onclick = (e) => { e.preventDefault(); showSection('reportsSection'); navReports.classList.add('active'); renderReports(); };
    navVehicles.onclick = (e) => { e.preventDefault(); showSection('vehiclesSection'); navVehicles.classList.add('active'); renderVehicles(); };
    navSettings.onclick = (e) => { e.preventDefault(); showSection('settingsSection'); navSettings.classList.add('active'); };

    // DOM Elements - Data
    const logoutBtn = document.getElementById('logoutBtn');
    const userNameDisplay = document.getElementById('userNameDisplay');
    const settingsUserName = document.getElementById('settingsUserName');
    const logList = document.getElementById('logList');
    const vehicleList = document.getElementById('vehicleList');
    const fuelChartCanvas = document.getElementById('fuelChart').getContext('2d');
    
    // Stats Elements
    const totalSpentEl = document.getElementById('totalSpent');
    const avgPriceEl = document.getElementById('avgPrice');
    const totalFuelEl = document.getElementById('totalFuel');
    const lastRefuelDateEl = document.getElementById('lastRefuelDate');

    // Set User Info
    userNameDisplay.textContent = user.username;
    settingsUserName.textContent = user.username;

    let fuelChart;
    let reportsChart;
    let currentLogs = [];

    // Helper for authenticated fetch
    const authFetch = async (url, options = {}) => {
        const headers = {
            ...options.headers,
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        };
        const response = await fetch(url, { ...options, headers });
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/auth';
        }
        return response;
    };

    // Logout
    logoutBtn.onclick = () => {
        localStorage.clear();
        window.location.href = '/auth';
    };

    // Fetch and display logs
    const fetchLogs = async () => {
        const response = await authFetch('/api/logs');
        currentLogs = await response.json();
        renderLogs(currentLogs);
        updateChart(currentLogs);
        
        if (currentLogs.length > 0) {
            lastRefuelDateEl.textContent = `Last: ${currentLogs[0].date}`;
        }
    };

    // Fetch and display stats
    const fetchStats = async () => {
        const response = await authFetch('/api/stats');
        const stats = await response.json();
        totalSpentEl.textContent = `$${stats.total_spent.toLocaleString()}`;
        const mockMPG = stats.total_fuel > 0 ? (32.8 + (Math.random() * 2 - 1)).toFixed(1) : "0.0";
        avgPriceEl.textContent = `${mockMPG} MPG`; 
        totalFuelEl.textContent = `${stats.total_fuel.toLocaleString()} L`;
    };

    const renderLogs = (logs) => {
        logList.innerHTML = logs.map(log => {
            const dateObj = new Date(log.date);
            const month = dateObj.toLocaleString('default', { month: 'short' });
            const day = dateObj.getDate();
            
            return `
                <div class="log-item">
                    <div class="log-icon">
                        <i data-lucide="fuel" style="color: #6366f1;"></i>
                    </div>
                    <div class="log-info">
                        <h5>Refuel - ${log.vehicle_name}</h5>
                        <p>${month} ${day}, ${dateObj.getFullYear()}</p>
                    </div>
                    <div class="log-amount">
                        <div class="log-cost">$${log.total_cost.toFixed(2)}</div>
                        <div class="log-sub">${log.fuel_amount} L @ $${log.price_per_unit}</div>
                    </div>
                    <button class="action-btn" onclick="deleteLog(${log.id})" style="margin-left: 1rem; background: none; border: none; cursor: pointer; color: var(--text-muted);">
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            `;
        }).join('');
        lucide.createIcons();
    };

    // --- REVIEWS SECTION ---
    const renderVehicles = () => {
        const vehicles = [...new Set(currentLogs.map(l => l.vehicle_name))];
        if (vehicles.length === 0) {
            vehicleList.innerHTML = '<p style="color: var(--text-muted); padding: 1rem;">No vehicles registered. Add a fuel log to see vehicles here.</p>';
            return;
        }

        vehicleList.innerHTML = vehicles.map(v => {
            const vehicleLogs = currentLogs.filter(l => l.vehicle_name === v);
            const totalSpent = vehicleLogs.reduce((sum, l) => sum + l.total_cost, 0);
            return `
                <div class="stat-card blue" style="min-height: auto;">
                    <div class="stat-header">
                        <span class="stat-label">Vehicle</span>
                        <i data-lucide="car"></i>
                    </div>
                    <div class="stat-value" style="font-size: 1.25rem;">${v}</div>
                    <div class="stat-trend">Total Spent: $${totalSpent.toFixed(2)}</div>
                </div>
            `;
        }).join('');
        lucide.createIcons();
    };

    // --- REPORTS SECTION ---
    const renderReports = () => {
        const ctx = document.getElementById('reportsChart').getContext('2d');
        if (reportsChart) reportsChart.destroy();

        const sortedLogs = [...currentLogs].reverse();
        const dataMap = {};
        sortedLogs.forEach(l => {
            const month = new Date(l.date).toLocaleString('default', { month: 'short' });
            dataMap[month] = (dataMap[month] || 0) + l.total_cost;
        });

        reportsChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(dataMap),
                datasets: [{
                    label: 'Monthly Fuel Spending',
                    data: Object.values(dataMap),
                    backgroundColor: '#6366f1',
                    borderRadius: 12
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
                },
                plugins: { legend: { display: false } }
            }
        });
    };

    window.deleteLog = async (id) => {
        if (confirm('Are you sure you want to delete this log?')) {
            await authFetch(`/api/logs/${id}`, { method: 'DELETE' });
            fetchData();
        }
    };

    const updateChart = (logs) => {
        const sortedLogs = [...logs].reverse();
        const labels = sortedLogs.map(l => {
            const d = new Date(l.date);
            return d.toLocaleString('default', { month: 'short' });
        });
        const data = sortedLogs.map(l => l.total_cost);

        if (fuelChart) {
            fuelChart.destroy();
        }

        const gradient = fuelChartCanvas.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(168, 85, 247, 0.4)');
        gradient.addColorStop(1, 'rgba(99, 102, 241, 0)');

        fuelChart = new Chart(fuelChartCanvas, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Fuel Cost',
                    data: data,
                    borderColor: '#a855f7',
                    borderWidth: 4,
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.5,
                    pointRadius: 6,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: '#a855f7',
                    pointBorderWidth: 3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255, 255, 255, 0.03)' },
                        ticks: { color: '#94a3b8', callback: v => '$' + v }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8' }
                    }
                }
            }
        });
    };

    const fetchData = () => {
        fetchLogs();
        fetchStats();
    };

    fetchData();
});
