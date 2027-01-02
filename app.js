// =============================================================================
// TECPLANNER · app.js
// =============================================================================
// Secciones:
//   1. ESTADO GLOBAL
//   2. ARRANQUE Y SELECCIÓN DE CARRERA
//   3. PERSISTENCIA (localStorage)
//   4. RENDERIZADO DEL ÁRBOL
//   5. CONEXIONES SVG Y HOVER
//   6. FILTROS DE SEMESTRE Y STATS DEL HUD
//   7. MODAL DE CURSO (abrir / guardar / cerrar)
//   8. MODO EDICIÓN RÁPIDA
//   9. ÉNFASIS
//  10. PERFIL ACADÉMICO (character sheet)
//  11. PROMEDIO PONDERADO (modal detallado)
//  12. CARGA MASIVA DE NOTAS
//  13. VISTA LISTA
//  14. SIMULADOR DE GRADUACIÓN
//  15. EXPORTAR / IMPORTAR
//  16. MODALES DE INFO (tutorial, acerca de)
//  17. ANÁLITICA (notificaciones Discord)
//  18. GENERADOR DE HORARIO PDF
// =============================================================================


// =============================================================================
// 1. ESTADO GLOBAL
// =============================================================================

let coursesDB          = [];   // Catálogo activo de cursos de la carrera cargada
let currentMajor       = null; // Clave de la carrera activa (ej: 'computacion')
let activeFilterSemester = null; // Semestre activo en el filtro del HUD
let currentCourse      = null; // Curso abierto en el modal de edición
let editMode           = null; // Modo de edición rápida: 'cursando' | 'aprobado' | null
let questLogView       = 'user'; // Vista del quest log: 'user' | 'original'
let viewMode           = 'tree'; // Vista principal: 'tree' | 'list'
let currentSearchQuery = '';

// Mapa de títulos de carrera para el HUD
const MAJOR_TITLES = {
    electrica: 'ING. ELÉCTRICA',
    electrica_electronica: 'ING. ELÉCTRICA · ELECTRÓNICA Y TELECOM.',
    electrica_energia: 'ING. ELÉCTRICA · ENERGÍA',
    electrica_computadoras: 'ING. ELÉCTRICA · COMPUTADORAS Y REDES',
    electrica_lic_control: 'LIC. ELÉCTRICA · CONTROL DIGITAL',
    electrica_lic_potencia: 'LIC. ELÉCTRICA · POTENCIA',
    electrica_lic_comunicacion: 'LIC. ELÉCTRICA · COMUNICACIÓN',
    fisica:                             'ING. FÍSICA',
    biotecnologia:                      'BIOTECNOLOGÍA',
    electronica:                        'ING. ELECTRÓNICA',
    computacion:                        'ING. COMPUTACIÓN',
    mecatronica:                        'ING. MECATRÓNICA',
    administracion:                     'ADMINISTRACIÓN',
    produccion:                         'ING. PRODUCCIÓN',
    mantenimiento:                      'ING. MANTENIMIENTO',
    computadores:                       'ING. COMPUTADORES',
    diseno:                             'ING. DISEÑO',
    ambiental:                          'ING. AMBIENTAL',
    ati:                                'ADM. TEC. INFORMACIÓN',
    materiales:                         'ING. MATERIALES',
    agricola:                           'ING. AGRÍCOLA',
    agronegocios:                       'ING. AGRONEGOCIOS',
    e_mate:                             'ENS. MATEMÁTICA',
    forestal:                           'ING. FORESTAL',
    forestal_manejoYproduccion:         'ING. FORESTAL · MANEJO',
    forestal_conservacionYrestauracion: 'ING. FORESTAL · CONSERVACIÓN',
    seguridad:                          'ING. SEGURIDAD LABORAL',

    biotec_una: 'BIOTEC. (UNA)',

    arquitectura:                    'ARQUITECTURA',
    agronomia:                       'ING. AGRONOMÍA',
    construccion:                    'ING. CONSTRUCCIÓN',
    produccion_limon:                'ING. PRODUCCIÓN IND. · LIMÓN',
    sostenibilidad_turistica:        'SOSTENIBILIDAD TURÍSTICA',
    diseno_707:                      'ING. DISEÑO · PLAN 707',
    diseno_productos:                'ING. DISEÑO · PRODUCTOS',
    diseno_visual:                   'ING. DISEÑO · VISUAL',
    electromecanica:                 'ING. ELECTROMECÁNICA',
    electromecanica_instalaciones:   'ING. ELECTROMECÁNICA · INSTALACIONES',
    electromecanica_aeronautica:     'ING. ELECTROMECÁNICA · AERONÁUTICA',
    electromecanica_ciberfisicos:    'ING. ELECTROMECÁNICA · CIBERFÍSICOS',
};


// =============================================================================
// 2. ARRANQUE Y SELECCIÓN DE CARRERA
// =============================================================================

// Otros planes que se ofrecen dentro de la tarjeta de una carrera
const OTROS_PLANES = {
    electromecanica: [{ key: 'mantenimiento', texto: 'Mantenimiento Industrial · Plan 1313 (anterior)' }],
    diseno:          [{ key: 'diseno_707', texto: 'Comunicación Visual · Plan 707 (anterior)' }],
    produccion:      [{ key: 'produccion_limon', texto: 'Bachillerato en Limón · Plan 1426' }],
};

// Planes reemplazados (planes_anteriores.js lo escribe el bot): siguen disponibles en "Otros planes"
(window.PLANES_ANTERIORES || []).forEach(p => {
    const actual = careers_information[p.key];
    const etiqueta = String(careers_information[p.grupo].plan);
    careers_information[p.grupo].plan = etiqueta.replace(String(p.plan || actual.plan), p.nuevo);
    actual.plan = p.nuevo;
    if (!p.anterior) return;

    curriculums[p.anterior] = p.cursos;
    careers_information[p.anterior] = { ...actual, plan: p.plan, modalidad: 'Plan anterior' };
    CURRICULUM_VERSIONS[p.anterior] = CURRICULUM_VERSIONS[p.key];
    MAJOR_TITLES[p.anterior] = `${MAJOR_TITLES[p.key] || p.key} · PLAN ${p.plan}`;
    (OTROS_PLANES[p.grupo] ??= []).push({ key: p.anterior, texto: `${actual.enfasisNombre ? actual.enfasisNombre + ' · ' : ''}Plan ${p.plan} (anterior)` });

    // quien ya tenía progreso sigue en el plan que estaba cursando
    const viejo = localStorage.getItem(`TecPlanner_Data_${p.key}`);
    if (!viejo || localStorage.getItem(`TecPlanner_Data_${p.anterior}`)) return;
    try { if ((JSON.parse(viejo).version || 1) >= p.version) return; } catch { return; }
    localStorage.setItem(`TecPlanner_Data_${p.anterior}`, viejo);
    localStorage.removeItem(`TecPlanner_Data_${p.key}`);
    if (localStorage.getItem('TecPlanner_ActiveMajor') === p.key) localStorage.setItem('TecPlanner_ActiveMajor', p.anterior);
});

// Inicializa las tarjetas de selección de carrera en la pantalla de inicio
document.querySelectorAll('.major-card').forEach(card => {
    const careerKey = card.dataset.career;
    const data = careers_information[careerKey];
    if (!data) { console.error('Falta careers_information.' + careerKey); card.style.display = 'none'; return; }

    const parts = [
        data.plan && data.plan !== '0' ? `Plan ${data.plan}` : null,
        data.grado,
        data.modalidad
    ].filter(Boolean);

    card.innerHTML = `
        <div class="major-icon">${data.icon}</div>
        <div class="major-title">${data.name.replace(/\s*(UCR|\(UNA\))$/, '')}</div>
        <div class="major-desc">${parts.join(' | ')}</div>
    `;

    card.onclick = () => selectMajor(careerKey, data.name.toUpperCase());

    const otros = OTROS_PLANES[careerKey];
    card.dataset.busqueda = sinTildes([data.name, careerKey === 'sostenibilidad_turistica' ? 'turismo' : '', ...(otros || []).map(o => o.texto)].join(' '));
    if (!otros) return;

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'plan-toggle';
    boton.setAttribute('aria-expanded', 'false');
    boton.textContent = 'Otros planes ▾';

    const lista = document.createElement('div');
    lista.className = 'plan-lista';
    lista.hidden = true;
    otros.forEach(o => {
        const opcion = document.createElement('button');
        opcion.type = 'button';
        opcion.textContent = o.texto;
        opcion.onclick = e => { e.stopPropagation(); selectMajor(o.key, careers_information[o.key].name.toUpperCase()); };
        lista.appendChild(opcion);
    });

    boton.onclick = e => {
        e.stopPropagation();
        lista.hidden = !lista.hidden;
        boton.setAttribute('aria-expanded', String(!lista.hidden));
        boton.textContent = lista.hidden ? 'Otros planes ▾' : 'Otros planes ▴';
    };
    card.append(boton, lista);
});

const UNIVERSIDAD_POR_CARRERA = { electrica: 'UCR', electrica_electronica: 'UCR', electrica_energia: 'UCR', electrica_computadoras: 'UCR', electrica_lic_control: 'UCR', electrica_lic_potencia: 'UCR', electrica_lic_comunicacion: 'UCR', medicina: 'UCR', matematica: 'UCR', microbiologia: 'UCR', biotec_una: 'UNA' };
function universidadDe(key) { return UNIVERSIDAD_POR_CARRERA[key] || 'TEC'; }

function sinTildes(texto) {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Busca en las tres universidades; sin texto vuelve a la pestaña activa
function buscarCarrera(texto) {
    const q = sinTildes(texto.trim());
    let total = 0;
    document.querySelectorAll('.uni-panel').forEach(panel => {
        let visibles = 0;
        panel.querySelectorAll('.major-card').forEach(card => {
            card.hidden = !!q && !(card.dataset.busqueda || '').includes(q);
            if (!card.hidden) visibles++;
        });
        const activa = document.querySelector('.uni-tab[aria-selected="true"]').dataset.uni;
        panel.hidden = q ? !visibles : panel.id !== `panel-${activa}`;
        total += visibles;
    });
    document.getElementById('careerEmpty').hidden = !q || total > 0;
}

function mostrarUniversidad(uni) {
    const buscador = document.getElementById('careerSearch');
    if (buscador && buscador.value) {
        buscador.value = '';
        document.querySelectorAll('.major-card').forEach(c => c.hidden = false);
        document.getElementById('careerEmpty').hidden = true;
    }
    document.querySelectorAll('.uni-tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.uni === uni)));
    document.querySelectorAll('.uni-panel').forEach(p => p.hidden = p.id !== `panel-${uni}`);
}

// Rellena la lista de carreras en el modal "Acerca de"
document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('careers-list');
    if (!container) return;
    const list = Object.values(careers_information)
        .map(c => `• ${c.name} (Plan ${c.plan})`)
        .join('<br>');
    container.innerHTML = list + '<br>Más carreras pronto.';
});

// Punto de entrada principal: decide si mostrar selector de carrera o cargar directamente
function bootSystem() {
    currentMajor = localStorage.getItem('TecPlanner_ActiveMajor');

    // La licenciatura ya no es un plan suelto: se abre dentro de la carrera
    const suelta = LICENCIATURA.electrica.find(o => o.key === currentMajor);
    if (suelta) {
        localStorage.setItem('TecPlanner_Lic_electrica', suelta.key);
        currentMajor = 'electrica';
        localStorage.setItem('TecPlanner_ActiveMajor', currentMajor);
    }

    // Una carrera que ya no se ofrece no debe cargarse
    if (currentMajor && !curriculums[currentMajor]) {
        localStorage.removeItem('TecPlanner_ActiveMajor');
        currentMajor = null;
    }

    if (currentMajor) {
        const title = MAJOR_TITLES[currentMajor] || currentMajor.toUpperCase();
        loadMajor(currentMajor, title);
    }

    renderEnfasisBtn();
}

// Llamado al hacer clic en una tarjeta de carrera
function selectMajor(majorKey, titleText) {
    localStorage.setItem('TecPlanner_ActiveMajor', majorKey);

    if (typeof umami !== 'undefined') {
        umami.track('carrera_seleccionada', { carrera: majorKey });
    }

    loadMajor(majorKey, titleText);
    switchAppMode('arbol');

    if (!localStorage.getItem('TecPlanner_TutorialSeen')) {
        startTour();
    }
}

// Carga el plan de estudios de una carrera y arranca la app
function loadMajor(majorKey, titleText) {
    currentMajor = majorKey;
    document.getElementById('hudTitle').innerText = `${universidadDe(majorKey)} · ${titleText.replace(/\s*(UCR|\(UNA\))$/i, '')}`;
    coursesDB = planDe(majorKey);

    init();
    renderEnfasisBtn();
    notifyOpen();
}

// Permite cambiar de carrera desde el perfil (sin borrar datos)
function resetMajor() {
    if (confirm('¿Estás seguro de cambiar de carrera? Esto ocultará tu progreso actual (no se borrará, solo se guardará internamente).')) {
        localStorage.removeItem('TecPlanner_ActiveMajor');
        localStorage.setItem('TecPlanner_LastMode', 'catalogo');
        history.replaceState(null, '', '#/catalogo');
        location.reload();
    }
}

// Inicializa listeners y render tras cargar una carrera
function debounce(fn, wait) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}
const drawConnectionsDebounced = debounce(drawConnections, 80);

function init() {
    loadFromLocal();
    cargarProgresoLic();
    renderGrid();
    renderButtons();
    loadCourseHistory();
    setTimeout(drawConnections, 100);
    window.addEventListener('resize', drawConnectionsDebounced);
    document.querySelector('.game-area').addEventListener('scroll', drawConnectionsDebounced, { passive: true });
    updateStats(activeFilterSemester);
    checkBackupReminder();
}


// =============================================================================
// 3. PERSISTENCIA (localStorage)
// =============================================================================

// Guarda el estado actual de coursesDB en localStorage, junto con la versión de la malla
function saveToLocal() {
    const guardar = (key, cursos) => localStorage.setItem(`TecPlanner_Data_${key}`,
        JSON.stringify({ version: CURRICULUM_VERSIONS[key] || 1, courses: cursos }));

    const lic = licActiva(currentMajor);
    if (!lic) return guardar(currentMajor, coursesDB);

    const ids = idsLic(lic.key);
    guardar(currentMajor, coursesDB.filter(c => !esDeLic(c, ids)));
    guardar(lic.key, coursesDB.filter(c => esDeLic(c, ids)));
}

function cargarProgresoLic() {
    const lic = licActiva(currentMajor);
    const raw = lic && localStorage.getItem(`TecPlanner_Data_${lic.key}`);
    if (!raw) return;
    try { applySavedCourses(JSON.parse(raw).courses || []); } catch (e) { /* respaldo dañado */ }
}

// Códigos que cambiaron en el plan oficial: el progreso guardado se traslada
const CODIGOS_RENOMBRADOS = { BI1101: 'BI1108', BI1102: 'BI1109' };

// Quien usaba Diseño antes de los énfasis sigue en su plan 707
(function migrarDiseno() {
    const viejo = localStorage.getItem('TecPlanner_Data_diseno');
    if (!viejo || localStorage.getItem('TecPlanner_Data_diseno_707')) return;
    try { if ((JSON.parse(viejo).version || 1) > 1) return; } catch { return; }
    localStorage.setItem('TecPlanner_Data_diseno_707', viejo);
    localStorage.removeItem('TecPlanner_Data_diseno');
    if (localStorage.getItem('TecPlanner_ActiveMajor') === 'diseno') localStorage.setItem('TecPlanner_ActiveMajor', 'diseno_707');
})();

// Aplica un arreglo de cursos guardados (localStorage o import) sobre coursesDB
function applySavedCourses(parsedData) {
    parsedData.forEach(savedCourse => {
        if (CODIGOS_RENOMBRADOS[savedCourse.id] && !coursesDB.some(c => c.id === savedCourse.id)) {
            savedCourse.id = CODIGOS_RENOMBRADOS[savedCourse.id];
        }
        let originalCourse = coursesDB.find(c => c.id === savedCourse.id);

        // Si es un intento (retry) que no existe aún en coursesDB, recrearlo completo
        if (!originalCourse && savedCourse.isRetry) {
            coursesDB.push({ ...savedCourse });
            return;
        }

        if (originalCourse) {
            originalCourse.userSem   = savedCourse.userSem;
            originalCourse.status    = savedCourse.status;
            originalCourse.grade     = savedCourse.grade;
            originalCourse.prof      = savedCourse.prof;
            originalCourse.modalidad = savedCourse.modalidad || '';
        }
    });
}

// Carga el estado guardado de la carrera activa y lo aplica a coursesDB.
// Soporta el formato viejo (array plano, sin versión) para no romper datos existentes.
function loadFromLocal() {
    const savedRaw = localStorage.getItem(`TecPlanner_Data_${currentMajor}`);
    if (!savedRaw) return;

    let saved;
    try { saved = JSON.parse(savedRaw); } catch (e) { return; }

    const esFormatoViejo  = Array.isArray(saved);
    const parsedData      = esFormatoViejo ? saved : (saved.courses || []);
    const savedVersion    = esFormatoViejo ? 0 : (saved.version || 0);
    const currentVersion  = CURRICULUM_VERSIONS[currentMajor] || 1;

    applySavedCourses(parsedData);

    if (savedVersion !== currentVersion) {
        warnCurriculumVersionMismatch(parsedData, savedVersion, currentVersion);
    }
}

// Detecta cursos guardados por el usuario que ya no existen en la malla actual
// (por ejemplo, tras una actualización del plan de estudios) y avisa sin borrar nada.
function warnCurriculumVersionMismatch(parsedData, savedVersion, currentVersion) {
    const idsActuales = new Set(coursesDB.map(c => c.id));
    const huerfanos = parsedData.filter(c =>
        !c.isRetry &&
        !idsActuales.has(c.id) &&
        (c.status === 'aprobado' || c.status === 'cursando' || hasSem(c.userSem))
    );

    if (huerfanos.length === 0) return;
    setTimeout(() => showCurriculumMismatchModal(huerfanos, savedVersion, currentVersion), 400);
}

// Modal informativo: cursos guardados que quedaron fuera del plan vigente
function showCurriculumMismatchModal(huerfanos, savedVersion, currentVersion) {
    const modal = document.createElement('div');
    modal.className     = 'modal-overlay';
    modal.style.cssText = 'display:flex; z-index:6500;';
    modal.onclick        = (e) => { if (e.target === modal) modal.remove(); };

    const rows = huerfanos.map(c => `
        <div style="padding:8px 12px; border-bottom:1px solid #2c3848; font-size:0.85rem;">
            <span style="color:var(--accent); font-weight:700;">${c.id}</span>
            <span style="color:#e5e7eb; margin-left:6px;">${c.name || ''}</span>
            ${hasSem(c.userSem) ? `<span style="color:var(--text-dim); margin-left:6px;">(S${c.userSem})</span>` : ''}
        </div>`).join('');

    modal.innerHTML = `
        <div class="modal-content" style="width:520px;">
            <div class="modal-header">
                <div class="modal-title-code" style="color:#f59e0b;">⚠️ PLAN DE ESTUDIOS ACTUALIZADO</div>
                <div class="modal-title-name" style="font-size:1.3rem;">Algunos cursos guardados ya no existen</div>
            </div>
            <div class="modal-body">
                <div style="background:rgba(245,158,11,0.08); border-left:4px solid #f59e0b; padding:14px;
                            border-radius:6px; font-size:0.88rem; color:var(--text-dim); line-height:1.6;">
                    Tu malla de <strong style="color:#e5e7eb;">${MAJOR_TITLES[currentMajor] || currentMajor}</strong> cambió de versión
                    (guardada: ${savedVersion || 'desconocida'} → actual: ${currentVersion}).
                    Los siguientes cursos que tenías guardados ya no están en el plan vigente, por lo que no aparecen en tu árbol,
                    pero <strong style="color:#e5e7eb;">tu progreso no se borró</strong>. Te recomendamos exportar un respaldo antes de seguir.
                </div>
                <div style="background:#141a23; border:1px solid #2c3848; border-radius:6px; margin-top:14px; max-height:220px; overflow-y:auto;">
                    ${rows}
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn-modal btn-cancel" onclick="exportJSON()">Exportar respaldo</button>
                <button class="btn-modal btn-confirm" onclick="this.closest('.modal-overlay').remove()">Entendido</button>
            </div>
        </div>`;

    document.body.appendChild(modal);
}

// Exporta el plan actual como archivo JSON descargable
function exportJSON() {
    const payload = {
        version: CURRICULUM_VERSIONS[currentMajor] || 1,
        major:   currentMajor,
        licenciatura: licActiva(currentMajor)?.key,
        courses: coursesDB
    };
    const dataStr = JSON.stringify(payload, null, 2);
    const blob    = new Blob([dataStr], { type: 'application/json' });
    const url     = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href     = url;
    a.download = `TecPlanner_${currentMajor}_Backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    localStorage.setItem('TecPlanner_LastExportDate', Date.now().toString());
}

// Importa un archivo JSON y aplica sus datos al plan actual.
// Soporta tanto el formato nuevo ({ version, major, courses }) como el
// formato viejo (array plano de cursos) para no romper respaldos antiguos.
function importJSON(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const parsed        = JSON.parse(e.target.result);
            const esFormatoViejo = Array.isArray(parsed);
            const importedData   = esFormatoViejo ? parsed : (parsed.courses || null);

            if (Array.isArray(importedData)) {
                const g = grupoLic(currentMajor);
                if (g && LICENCIATURA[g].some(o => o.key === parsed.licenciatura) && licActiva(currentMajor)?.key !== parsed.licenciatura) {
                    saveToLocal();
                    localStorage.setItem(`TecPlanner_Lic_${g}`, parsed.licenciatura);
                    coursesDB = planDe(currentMajor);
                    loadFromLocal();
                    cargarProgresoLic();
                    renderEnfasisBtn();
                }
                applySavedCourses(importedData);

                saveToLocal();
                renderGrid();
                renderButtons();
                drawConnections();
                updateStats(activeFilterSemester);
                if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();

                const importedVersion = esFormatoViejo ? 0 : (parsed.version || 0);
                const currentVersion  = CURRICULUM_VERSIONS[currentMajor] || 1;
                if (importedVersion !== currentVersion) {
                    warnCurriculumVersionMismatch(importedData, importedVersion, currentVersion);
                }

                alert('SISTEMA ACTUALIZADO: Los datos se cargaron con éxito.');
            } else {
                alert('ERROR: El archivo no tiene el formato correcto.');
            }
        } catch (err) {
            alert('ERROR CRÍTICO: No se pudo leer el archivo JSON.');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

// Reinicio completo: modal de confirmación con checkbox
function confirmReset() {
    const modal = document.createElement('div');
    modal.className       = 'modal-overlay';
    modal.style.display   = 'flex';
    modal.style.zIndex    = '5000';

    modal.innerHTML = `
        <div class="modal-content" style="width: 500px; max-width: 90vw;">
            <div class="modal-header">
                <div class="modal-title-code" style="color: #f15e5e;">⚠️ REINICIAR TODO</div>
                <div class="modal-title-name">¿Estás completamente seguro?</div>
            </div>
            <div class="modal-body">
                <div style="background: rgba(239, 68, 68, 0.1); border-left: 4px solid #ef4444; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                    <p style="margin: 0 0 15px 0; font-weight: 700; color: #f15e5e; font-size: 1.1rem;">Esta acción es IRREVERSIBLE</p>
                    <p style="margin: 0; line-height: 1.6; color: var(--text-main);">Se eliminarán permanentemente:</p>
                    <ul style="margin: 10px 0 0 20px; line-height: 1.8; color: var(--text-dim);">
                        <li>Todos los semestres planificados</li>
                        <li>Todos los estados de cursos (aprobado/cursando)</li>
                        <li>Todas las notas guardadas</li>
                        <li>Información de profesores</li>
                        <li>Tu promedio ponderado</li>
                    </ul>
                </div>
                <div style="background: rgba(59, 130, 246, 0.1); border-left: 4px solid #3b82f6; padding: 15px; border-radius: 8px;">
                    <p style="margin: 0; color: var(--text-main); font-size: 0.95rem;">
                        <strong>Tip:</strong> Si solo quieres cambiar de carrera, usa el botón
                        <strong style="color: var(--accent);">"CAMBIAR CARRERA"</strong> en tu perfil.
                    </p>
                </div>
                <div style="margin-top: 25px; padding: 15px; background: #141a23; border-radius: 8px; border: 1px solid #2c3848;">
                    <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; user-select: none;">
                        <input type="checkbox" id="confirmCheckbox" style="width: 20px; height: 20px; cursor: pointer;">
                        <span style="color: var(--text-main); font-size: 0.95rem;">Entiendo que esta acción no se puede deshacer</span>
                    </label>
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn-modal btn-cancel" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
                <button class="btn-modal" id="btnConfirmReset"
                        style="background: #ef4444; color: #fff; opacity: 0.5; cursor: not-allowed;" disabled>
                    Sí, Reiniciar Todo
                </button>
            </div>
        </div>`;

    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    document.body.appendChild(modal);

    const checkbox  = document.getElementById('confirmCheckbox');
    const btnConfirm = document.getElementById('btnConfirmReset');

    checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
            btnConfirm.disabled      = false;
            btnConfirm.style.opacity = '1';
            btnConfirm.style.cursor  = 'pointer';
            btnConfirm.onclick       = () => resetEverything(modal);
        } else {
            btnConfirm.disabled      = true;
            btnConfirm.style.opacity = '0.5';
            btnConfirm.style.cursor  = 'not-allowed';
            btnConfirm.onclick       = null;
        }
    });
}

// Borra todos los datos de TecPlanner del localStorage y recarga la página
function resetEverything(modal) {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('TecPlanner_')) keysToRemove.push(key);
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));

    if (modal) modal.remove();

    const successModal = document.createElement('div');
    successModal.className     = 'modal-overlay';
    successModal.style.display = 'flex';
    successModal.style.zIndex  = '5001';
    successModal.innerHTML = `
        <div class="modal-content" style="width: 400px; max-width: 90vw; text-align: center;">
            <div class="modal-body" style="padding: 40px 30px;">
                <div style="font-size: 4rem; margin-bottom: 20px;">✅</div>
                <h2 style="margin: 0 0 15px 0; color: #5ff1c0; font-size: 1.8rem;">¡Reinicio Completo!</h2>
                <p style="margin: 0; color: var(--text-dim); font-size: 1rem; line-height: 1.6;">
                    Todos tus datos han sido eliminados.<br>
                    La página se recargará en <span id="countdown">3</span> segundos...
                </p>
            </div>
        </div>`;
    document.body.appendChild(successModal);

    let countdown = 3;
    const countdownEl = document.getElementById('countdown');
    const interval = setInterval(() => {
        countdown--;
        if (countdownEl) countdownEl.textContent = countdown;
        if (countdown <= 0) { clearInterval(interval); location.reload(); }
    }, 1000);
}


// =============================================================================
// 3b. RECORDATORIO DE RESPALDO
// =============================================================================
// Se revisa en cada entrada a la página, pero solo se muestra si ya pasó al
// menos 1 día completo desde la última vez que se mostró (independientemente
// de cuántas veces haya entrado el usuario en ese lapso).

const BACKUP_REMINDER_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 día

// Revisa si corresponde mostrar el recordatorio de respaldo
function checkBackupReminder() {
    const ultimaVezMostrado = parseInt(localStorage.getItem('TecPlanner_LastBackupReminder') || '0');
    const ahora             = Date.now();
    if (ahora - ultimaVezMostrado < BACKUP_REMINDER_INTERVAL_MS) return;

    localStorage.setItem('TecPlanner_LastBackupReminder', ahora.toString());
    showBackupReminderToast();
}

// Muestra un aviso no intrusivo sugiriendo descargar un respaldo
function showBackupReminderToast() {
    if (document.getElementById('backupReminderToast')) return;

    const lastExport = parseInt(localStorage.getItem('TecPlanner_LastExportDate') || '0');
    let subtitle;
    if (lastExport > 0) {
        const dias = Math.floor((Date.now() - lastExport) / BACKUP_REMINDER_INTERVAL_MS);
        subtitle = dias <= 0 ? 'Tu último respaldo fue hoy.' : `Tu último respaldo fue hace ${dias} día${dias !== 1 ? 's' : ''}.`;
    } else {
        subtitle = 'Todavía no has descargado un respaldo de tu plan.';
    }

    const toast = document.createElement('div');
    toast.id = 'backupReminderToast';
    toast.style.cssText = `
        position: fixed; bottom: 90px; right: 20px; z-index: 4500;
        background: #19181c; border: 1px solid #333; border-left: 4px solid #10b981;
        border-radius: 8px; padding: 16px 18px; width: 300px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.6); animation: slideUp 0.3s ease;
        font-family: 'Inter', system-ui, sans-serif;
    `;
    toast.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <div style="font-weight:700; color:#e5e7eb; font-size:0.95rem;">Respaldo de tu plan</div>
            <button onclick="dismissBackupReminder()"
                    style="background:none; border:none; color:var(--text-dim); font-size:1.2rem; cursor:pointer; line-height:1; padding:0;">×</button>
        </div>
        <div style="color: var(--text-dim); font-size: 0.82rem; margin: 8px 0 14px; line-height:1.4;">
            ${subtitle} Tus datos viven solo en este navegador y se pueden perder fácilmente.
        </div>
        <div style="display:flex; gap:10px;">
            <button onclick="dismissBackupReminder()"
                    style="flex:1; background:transparent; border:1px solid #2c3848; color:var(--text-dim); padding:8px;
                           border-radius:6px; cursor:pointer; font-family:'Inter', system-ui, sans-serif; font-weight:700; font-size:0.8rem;">
                Ahora no
            </button>
            <button onclick="exportJSON(); dismissBackupReminder();"
                    style="flex:1; background:#10b981; border:none; color:#000; padding:8px;
                           border-radius:6px; cursor:pointer; font-family:'Inter', system-ui, sans-serif; font-weight:700; font-size:0.8rem;">
                Descargar
            </button>
        </div>`;

    document.body.appendChild(toast);
}

// Cierra el aviso de respaldo
function dismissBackupReminder() {
    document.getElementById('backupReminderToast')?.remove();
}


// =============================================================================
// 4. RENDERIZADO DEL ÁRBOL
// =============================================================================

// Genera todo el árbol de nodos en pantalla
function renderGrid() {
    const container = document.getElementById('treeGrid');
    const svg       = document.getElementById('connections');

    // Limpiar columnas anteriores (conservar el SVG)
    while (container.childNodes.length > 2) {
        if (container.lastChild !== svg) container.removeChild(container.lastChild);
    }

    // Agrupar cursos por bloque
    const blocks = {};
    coursesDB.forEach(c => {
        if (!blocks[c.block]) blocks[c.block] = [];
        blocks[c.block].push(c);
    });

    Object.keys(blocks).sort((a, b) => a - b).forEach(blockNum => {
        const col = document.createElement('div');
        col.className = 'semester-column';
        col.innerHTML = `<div class="column-header">BLOQUE ${blockNum}</div>`;

        blocks[blockNum].forEach(c => {
            // Clases de timing (adelantado / atrasado / verano)
            let timingClass = '';
            if (hasSem(c.userSem)) {
                if (c.userSem % 1 !== 0)       timingClass = 'timing-verano';
                else if (c.userSem > c.block)   timingClass = 'timing-atrasado';
                else if (c.userSem < c.block)   timingClass = 'timing-adelantado';
            }

            // Badge de curso clave (desbloquea 3+ cursos)
            const unlocksCount = coursesDB.filter(course => course.reqs.includes(c.id)).length;
            const keyBadge = unlocksCount >= 3
                ? `<div class="key-course-badge" title="Desbloquea ${unlocksCount} cursos">🔑 ${unlocksCount}</div>`
                : '';

            const retryBadge = c.isRetry
            ? `<div style="position:absolute;top:-8px;right:-8px;background:#f59e0b;color:#000;font-size:0.6rem;padding:2px 5px;border-radius:8px;font-weight:bold;">Intento</div>
            <button onclick="event.stopPropagation(); deleteRetryCourse('${c.id}')" title="Eliminar este intento"
                    style="position:absolute;bottom:-10px;left:50%;transform:translateX(-50%);background:#ef4444;color:#fff;
                        border:2px solid #2c3848;padding:3px 10px;border-radius:12px;display:flex;align-items:center;gap:4px;
                        font-size:0.68rem;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(239,68,68,0.6);
                        font-family:'Inter', system-ui, sans-serif;white-space:nowrap;">Eliminar</button>`
            : '';
            const node       = document.createElement('div');
            const nodeStatus = c.status || 'pendiente';

            node.className       = `node ${hasSem(c.userSem) ? 'in-user-semester' : ''} ${timingClass} status-${nodeStatus}`;
            node.id              = c.id;
            node.dataset.userSem = hasSem(c.userSem) ? c.userSem : '';
            node.innerHTML = `
                <div class="node-code"><span>${c.id}</span> <span class="user-sem-badge">S${c.userSem}</span></div>
                <div class="node-name">${c.name}</div>
                <div class="node-credits">${c.cred} cr</div>
                ${keyBadge}
                ${retryBadge}
            `;

            node.onmouseenter = () => handleHover(c.id, true);
            node.onmouseleave = () => handleHover(c.id, false);
            node.onclick      = () => {
                if (editMode) {
                    c.status = (c.status === editMode) ? 'pendiente' : editMode;
                    saveToLocal();
                    renderGrid();
                    drawConnections();
                    updateStats(activeFilterSemester);
                    if (activeFilterSemester) filterByUserSemester(activeFilterSemester);
                    if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();
                } else {
                    openModal(c);
                }
            };

            col.appendChild(node);
        });

        container.appendChild(col);

        // Columna de bifurcación donde se separan los énfasis
        if (grupoEnfasis(currentMajor) && parseInt(blockNum) === bloqueBifurcacion(currentMajor)) {
            container.appendChild(buildEnfasisColumn());
        }
    });

    checkAnomalies();
    if (currentSearchQuery) searchCourse(currentSearchQuery);
}

// Renderiza los botones de semestre en el HUD
function renderButtons() {
    const container = document.getElementById('userSemestersBtn');
    const periods   = [...new Set(coursesDB.map(c => parseFloat(c.userSem)).filter(n => !isNaN(n) && n >= 0))].sort((a, b) => a - b);

    let html = `<button class="btn-sem" id="btnSnull" onclick="filterByUserSemester(null)">TODOS</button>`;
    periods.forEach(p => {
        const isSummer = p % 1 !== 0;
        const label    = isSummer ? `VERANO ${Math.floor(p)}` : `MI S${p}`;
        const btnId    = `btnS${p.toString().replace('.', '_')}`;
        html += `<button class="btn-sem" id="${btnId}" onclick="filterByUserSemester(${p})">${label}</button>`;
    });
    container.innerHTML = html;

    if (activeFilterSemester === null) {
        document.getElementById('btnSnull').classList.add('active');
    } else {
        const activeBtn = document.getElementById(`btnS${activeFilterSemester.toString().replace('.', '_')}`);
        if (activeBtn) activeBtn.classList.add('active');
    }
}

// Detecta anomalías de requisitos/correquisitos y marca los nodos afectados
function checkAnomalies() {
    document.querySelectorAll('.anomaly-badge').forEach(e => e.remove());
    document.querySelectorAll('.node').forEach(n => n.classList.remove('anomaly'));

    coursesDB.forEach(c => {
        if (!hasSem(c.userSem)) return;

        let isAnomaly = false;
        const errorMsg = [];

        c.reqs.forEach(reqId => {
            const reqCourse = coursesDB.find(x => x.id === resolveCourseId(reqId));
            if (!reqCourse || reqCourse.status === 'aprobado') return;
            if (!reqCourse.userSem || reqCourse.userSem >= c.userSem) {
                isAnomaly = true;
                errorMsg.push(`Requiere ${reqId} antes del S${c.userSem}`);
            }
        });

        c.coreqs.forEach(coreqId => {
            const coreqCourse = coursesDB.find(x => x.id === resolveCourseId(coreqId));
            if (!coreqCourse || coreqCourse.status === 'aprobado') return;
            if (!coreqCourse.userSem || coreqCourse.userSem > c.userSem) {
                isAnomaly = true;
                errorMsg.push(`El correquisito ${coreqId} no puede ir después del S${c.userSem}`);
            }
        });

        if (isAnomaly) {
            const node = document.getElementById(c.id);
            if (node) {
                node.classList.add('anomaly');
                const badge      = document.createElement('div');
                badge.className  = 'anomaly-badge';
                badge.title      = errorMsg.join(' | ');
                badge.innerText  = '⚠️';
                node.appendChild(badge);
            }
        }
    });
}


// =============================================================================
// 5. CONEXIONES SVG Y HOVER
// =============================================================================

// Redibuja todas las líneas de conexión entre nodos
function drawConnections() {
    const svg       = document.getElementById('connections');
    const container = document.getElementById('treeGrid');
    svg.innerHTML   = '';
    svg.setAttribute('width',  container.scrollWidth);
    svg.setAttribute('height', container.scrollHeight);

    coursesDB.forEach(c => {
        c.reqs.forEach(req    => drawOrthogonalPath(resolveCourseId(req), c.id, svg));
        c.coreqs.forEach(coreq => drawOrthogonalPath(c.id, resolveCourseId(coreq), svg, true));
    });
}

// Dibuja un path SVG entre dos nodos (ortogonal para reqs, diagonal para coreqs)
function drawOrthogonalPath(fromId, toId, svg, isCoreq = false) {
    const startEl = document.getElementById(fromId);
    const endEl   = document.getElementById(toId);
    if (!startEl || !endEl) return;

    const svgRect   = svg.getBoundingClientRect();
    const startRect = startEl.getBoundingClientRect();
    const endRect   = endEl.getBoundingClientRect();

    const startX = startRect.right  - svgRect.left;
    const startY = startRect.top    + startRect.height / 2 - svgRect.top;
    const endX   = endRect.left     - svgRect.left;
    const endY   = endRect.top      + endRect.height / 2 - svgRect.top;

    let d;
    if (isCoreq) {
        d = `M ${startX} ${startY} L ${endX} ${endY}`;
    } else {
        const midX = (startX + endX) / 2;
        d = `M ${startX} ${startY} L ${midX} ${startY} L ${midX} ${endY} L ${endX} ${endY}`;
    }

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d',  d);
    path.setAttribute('id', `line-${fromId}-${toId}`);
    svg.appendChild(path);
}

// Activa/desactiva el modo hover sobre un nodo: resalta relaciones
function handleHover(id, active) {
    if (active) {
        document.body.classList.add('hover-mode');
        document.getElementById(id).classList.add('highlight-main');

        const course = coursesDB.find(c => c.id === id);
        course.reqs.forEach(req   => highlightRel(resolveCourseId(req), id, 'path-req',    'highlight-req'));
        course.coreqs.forEach(co  => highlightRel(id, resolveCourseId(co), 'path-coreq',   'highlight-coreq'));
        coursesDB.filter(c => c.reqs.some(r => resolveCourseId(r) === id))
                .forEach(unl     => highlightRel(id, unl.id, 'path-unlock', 'highlight-unlock'));
    } else {
        document.body.classList.remove('hover-mode');
        document.querySelectorAll('.node').forEach(n => {
            n.classList.remove('highlight-main', 'highlight-req', 'highlight-coreq', 'highlight-unlock');
            n.style.opacity = '';
            n.style.filter  = '';
        });
        document.querySelectorAll('path').forEach(p => p.setAttribute('class', ''));
        if (activeFilterSemester) filterByUserSemester(activeFilterSemester);
    }
}

// Aplica clases de resaltado a dos nodos y a la línea entre ellos
function highlightRel(from, to, lineClass, nodeClass) {
    const el1 = document.getElementById(from);
    const el2 = document.getElementById(to);
    if (el1) { el1.classList.add(nodeClass); el1.style.opacity = '1'; el1.style.filter = 'none'; }
    if (el2) { el2.classList.add(nodeClass); el2.style.opacity = '1'; el2.style.filter = 'none'; }
    const line = document.getElementById(`line-${from}-${to}`);
    if (line) line.setAttribute('class', lineClass);
}


// =============================================================================
// 6. FILTROS DE SEMESTRE Y STATS DEL HUD
// =============================================================================

// Activa el filtro de semestre: resalta cursos del semestre y los desbloqueados
function filterByUserSemester(sem) {
    activeFilterSemester = sem;
    updateStats(sem);

    document.querySelectorAll('.btn-sem').forEach(b => b.classList.remove('active', 'active-summer'));

    if (sem !== null) {
        const btnId = `btnS${sem.toString().replace('.', '_')}`;
        const btn   = document.getElementById(btnId);
        if (btn) {
            btn.classList.add('active');
            if (sem % 1 !== 0) btn.classList.add('active-summer');
        }

        document.body.classList.add('filtering-active');

        const passedIds = coursesDB
            .filter(c => c.status === 'aprobado' || (c.userSem !== null && c.userSem <= sem))
            .map(c => c.id);

        document.querySelectorAll('.node').forEach(n => {
            n.classList.remove('filter-selected', 'filter-unlocked');
            const courseUserSem = parseFloat(n.dataset.userSem);
            const cData = coursesDB.find(c => c.id === n.id);

            if (courseUserSem === sem) {
                n.classList.add('filter-selected');
            } else if (isNaN(courseUserSem) || courseUserSem > sem) {
                if (!cData) return;
                const allReqsMet = cData.reqs.length === 0 ||
                    cData.reqs.filter(r => passedIds.includes(resolveCourseId(r))).length === cData.reqs.length;
                const coreqsAvailable = cData.coreqs.every(coId => {
                    const rc = resolveCourseId(coId);
                    if (passedIds.includes(rc)) return true;
                    const coCourse = coursesDB.find(x => x.id === rc);
                    return coCourse && coCourse.reqs.every(r => passedIds.includes(resolveCourseId(r)));
                });
                if (allReqsMet && coreqsAvailable) n.classList.add('filter-unlocked');
            }
        });
    } else {
        document.body.classList.remove('filtering-active');
        document.querySelectorAll('.node').forEach(n => n.classList.remove('filter-selected', 'filter-unlocked'));
        document.getElementById('btnSnull')?.classList.add('active');
    }
}

// Actualiza los contadores de créditos en el HUD
function updateStats(sem) {
    const panel = document.getElementById('statsPanel');
    if (panel) panel.style.display = 'flex';

    const userSpan  = document.getElementById('dispUserCreds');
    const blockSpan = document.getElementById('dispBlockCreds');
    const descUser  = document.getElementById('descUserCreds');
    const descBlock = document.getElementById('descBlockCreds');

    if (sem === null) {
        const totalCreds    = coursesDB.filter(c => !c.isRetry).reduce((sum, c) => sum + c.cred, 0);
        const approvedCreds = coursesDB.filter(c => c.status === 'aprobado').reduce((sum, c) => sum + c.cred, 0);
        if (userSpan)  { userSpan.innerText = approvedCreds; userSpan.className = 'stat-num'; userSpan.style.color = 'var(--filter-unlocked)'; }
        if (blockSpan) blockSpan.innerText = totalCreds;
        if (descUser)  descUser.innerText  = 'Aprobados';
        if (descBlock) descBlock.innerText = 'Total Carrera';
    } else {
        const myCredits      = coursesDB.filter(c => parseFloat(c.userSem) === sem).reduce((sum, c) => sum + c.cred, 0);
        const officialCredits = coursesDB.filter(c => c.block === sem).reduce((sum, c) => sum + c.cred, 0);
        if (userSpan) {
            userSpan.innerText  = myCredits;
            userSpan.className  = 'stat-num';
            userSpan.style.color = '';
            if (myCredits > officialCredits) userSpan.classList.add('over');
            if (myCredits < officialCredits) userSpan.classList.add('under');
        }
        if (blockSpan) blockSpan.innerText = officialCredits;
        if (descUser)  descUser.innerText  = 'Mis Créditos';
        if (descBlock) descBlock.innerText = 'Oficiales';
    }
}

// Búsqueda en tiempo real de cursos por código o nombre
function searchCourse(query) {
    currentSearchQuery = query;
    const nodes     = document.querySelectorAll('.node');
    const resultsEl = document.getElementById('searchResultsCount');

    if (!query.trim()) {
        nodes.forEach(n => { n.style.opacity = '1'; n.style.filter = 'none'; n.style.transform = ''; n.style.boxShadow = ''; });
        if (resultsEl) { resultsEl.style.display = 'none'; resultsEl.textContent = ''; }
        return;
    }

    const q = query.toLowerCase();
    let matchCount = 0;
    let firstMatch = null;

    nodes.forEach(n => {
        const course = coursesDB.find(c => c.id === n.id);
        if (!course) return;
        const matches = course.id.toLowerCase().includes(q) || course.name.toLowerCase().includes(q);

        if (matches) {
            matchCount++;
            n.style.opacity   = '1';
            n.style.filter    = 'none';
            n.style.transform = 'scale(1.1)';
            n.style.boxShadow = '0 0 20px var(--filter-selected)';
            if (!firstMatch) {
                firstMatch = n;
                setTimeout(() => n.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
            }
        } else {
            n.style.opacity   = '0.2';
            n.style.filter    = 'grayscale(80%)';
            n.style.transform = 'scale(1)';
            n.style.boxShadow = '';
        }
    });

    if (resultsEl) {
        resultsEl.style.display = 'block';
        resultsEl.textContent   = matchCount === 0 ? '❌ Sin resultados' : `${matchCount} resultado${matchCount !== 1 ? 's' : ''}`;
        resultsEl.style.color   = matchCount === 0 ? '#ef4444' : 'var(--filter-selected)';
    }
}


// =============================================================================
// 7. MODAL DE CURSO (abrir / guardar / cerrar)
// =============================================================================

// Abre el modal de edición de un curso
function openModal(c) {
    currentCourse = c;
    renderAperturaInfo(c.id);
    const modal   = document.getElementById('courseModal');
    document.getElementById('modalCode').innerText   = `${c.id} • ${c.cred} Créditos`;
    document.getElementById('modalName').innerText   = c.name;
    document.getElementById('inpUserSem').value      = c.userSem || '';
    document.getElementById('inpProf').value         = c.prof    || '';
    document.getElementById('inpGrade').value        = (c.grade !== null && c.grade !== undefined) ? c.grade : '';
    document.getElementById('inpModalidad').value    = c.modalidad || '';
    setStatus(c.status || 'pendiente');

    modal.style.display = 'flex';
}

// Cierra el modal de edición de curso
function closeModal() {
    document.getElementById('courseModal').style.display = 'none';
}

// Actualiza el botón de estado activo en el selector del modal
function setStatus(status) {
    document.getElementById('inpStatus').value = status;
    document.querySelectorAll('.status-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.val === status);
    });
}

// Genera un id único para el intento (MA1102 -> MA1102_R2, _R3...)
function nextRetryId(baseId) {
    let n = 2;
    while (coursesDB.some(c => c.id === `${baseId}_R${n}`)) n++;
    return `${baseId}_R${n}`;
}

// Crea una copia independiente del curso como nuevo intento
function addCourseRetry(course) {
    const retry = {
        ...course,
        id: nextRetryId(course.id),
        reqs: [], coreqs: [],
        status: 'pendiente', userSem: null, grade: null,
        prof: '', modalidad: '',
        isRetry: true, originalId: course.id
    };
    coursesDB.push(retry);
    saveToLocal();
    renderGrid();
    renderButtons();
    drawConnections();
}

// Pregunta si se desea agregar un intento tras reprobar
function askAddRetry(course) {
    const yaExiste = coursesDB.some(c => c.originalId === course.id && c.status !== 'aprobado');
    if (yaExiste) return;
    if (confirm(`❌ ${course.id} quedó reprobado.\n¿Deseas agregar un nuevo intento como tarjeta individual?`)) {
        addCourseRetry(course);
    }
}

// Elimina una tarjeta de intento
function deleteRetryCourse(id) {
    if (!confirm('¿Eliminar este intento del curso?')) return;
    coursesDB = coursesDB.filter(c => c.id !== id);
    saveToLocal();
    renderGrid();
    renderButtons();
    drawConnections();
    updateStats(activeFilterSemester);
}

// Devuelve el id del intento más reciente de un curso (o el original si no hay reintentos)
function resolveCourseId(baseId) {
    const retries = coursesDB.filter(c => c.originalId === baseId);
    return retries.length ? retries[retries.length - 1].id : baseId;
}

function hasSem(v) {
    return v !== null && v !== undefined && v !== '';
}

// Guarda los datos editados del curso y actualiza la interfaz
function saveCourseData() {
    try {
        const val = document.getElementById('inpUserSem').value;

        if (val !== '') {
            const num       = parseFloat(val);
            const isDecimal = num % 1 !== 0;
            if (isDecimal) {
                const base = Math.floor(num);
                if (base % 2 !== 0) {
                    alert('❌ Verano inválido. Los veranos solo existen después de semestres pares.\nVálidos: 2.5, 4.5, 6.5...\nInválidos: 1.5, 3.5, 5.5...');
                    return;
                }
            }
        }

        currentCourse.userSem    = val !== '' ? parseFloat(val) : null;
        currentCourse.status     = document.getElementById('inpStatus').value;
        currentCourse.prof       = document.getElementById('inpProf').value.trim();
        currentCourse.modalidad  = document.getElementById('inpModalidad').value;
        const gradeVal            = document.getElementById('inpGrade').value.trim();
        currentCourse.grade      = gradeVal === '' ? null : gradeVal;

        if (currentCourse.status === 'aprobado' && gradeVal !== '' && parseFloat(gradeVal) < 70) {
            currentCourse.status = 'reprobado';
        }
        if (!currentCourse.isRetry && currentCourse.status === 'reprobado') {
            askAddRetry(currentCourse);
        }

        saveToLocal();
        renderGrid();
        renderButtons();
        drawConnections();

        if (activeFilterSemester !== null) filterByUserSemester(activeFilterSemester);
        else updateStats(null);

        if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();
    } catch (err) {
        console.error('Error guardando curso:', err);
    } finally {
        closeModal();
    }
}


// =============================================================================
// 8. MODO EDICIÓN RÁPIDA
// =============================================================================

// Activa o desactiva el modo de edición rápida (marcar cursando / aprobado con un clic)
function toggleEditMode(mode) {
    if (editMode === mode) {
        editMode = null;
        document.body.classList.remove('edit-mode', `edit-mode-${mode}`);
        document.getElementById(`btnEdit${mode.charAt(0).toUpperCase() + mode.slice(1)}`).classList.remove(`active-${mode}`);
    } else {
        if (editMode) {
            document.body.classList.remove(`edit-mode-${editMode}`);
            document.getElementById(`btnEdit${editMode.charAt(0).toUpperCase() + editMode.slice(1)}`).classList.remove(`active-${editMode}`);
        }
        editMode = mode;
        document.body.classList.add('edit-mode', `edit-mode-${mode}`);
        document.getElementById(`btnEdit${mode.charAt(0).toUpperCase() + mode.slice(1)}`).classList.add(`active-${mode}`);
    }
}


// =============================================================================
// 9. ÉNFASIS
// =============================================================================

// Carreras con énfasis: la clave del grupo es el plan común; cada opción es una carrera propia
const ENFASIS = {
    electrica: { titulo: 'ING. ELÉCTRICA', opciones: [
        { key: 'electrica_electronica', nombre: 'Electrónica y Telecomunicaciones', corto: 'Electrónica', color: '#10b981' },
        { key: 'electrica_energia', nombre: 'Sistemas de Energía', corto: 'Energía', color: '#3b82f6' },
        { key: 'electrica_computadoras', nombre: 'Computadoras y Redes', corto: 'Computadoras', color: '#a78bfa' },
    ] },
    forestal: { titulo: 'ING. FORESTAL', opciones: [
        { key: 'forestal_manejoYproduccion', nombre: 'Manejo y Producción', corto: 'Manejo', color: '#10b981' },
        { key: 'forestal_conservacionYrestauracion', nombre: 'Conservación y Restauración', corto: 'Conservación', color: '#3b82f6' },
    ] },
    diseno: { titulo: 'ING. DISEÑO INDUSTRIAL', opciones: [
        { key: 'diseno_productos', nombre: 'Desarrollo de Productos', corto: 'Productos', color: '#10b981' },
        { key: 'diseno_visual', nombre: 'Comunicación Visual', corto: 'Visual', color: '#3b82f6' },
    ] },
    electromecanica: { titulo: 'ING. ELECTROMECÁNICA', opciones: [
        { key: 'electromecanica_instalaciones', nombre: 'Instalaciones Electromecánicas', corto: 'Instalaciones', color: '#10b981' },
        { key: 'electromecanica_aeronautica', nombre: 'Aeronáutica', corto: 'Aeronáutica', color: '#3b82f6' },
        { key: 'electromecanica_ciberfisicos', nombre: 'Sistemas Ciberfísicos', corto: 'Ciberfísicos', color: '#a78bfa' },
    ] },
};

// Carreras con licenciatura aparte: sus ciclos se agregan al final del plan.
// Si la carrera no tiene licenciatura por énfasis, basta una sola opción.
const LICENCIATURA = {
    electrica: [
        { key: 'electrica_lic_control', nombre: 'Control Electrónico Digital', corto: 'Control', color: '#10b981' },
        { key: 'electrica_lic_potencia', nombre: 'Sistemas de Potencia', corto: 'Potencia', color: '#3b82f6' },
        { key: 'electrica_lic_comunicacion', nombre: 'Sistemas de Comunicación', corto: 'Comunicación', color: '#a78bfa' },
    ],
};

// Grupo al que se le puede sumar licenciatura; con énfasis, primero hay que elegir uno
function grupoLic(key) {
    const g = grupoEnfasis(key) || key;
    return LICENCIATURA[g] && (!ENFASIS[g] || datosEnfasis(key)) ? g : null;
}
function licActiva(key) {
    const g = grupoLic(key);
    return g ? LICENCIATURA[g].find(o => o.key === localStorage.getItem(`TecPlanner_Lic_${g}`)) || null : null;
}
// Plan de la carrera más la licenciatura elegida. Un requisito "A o B" trae ambos: queda el que exista en el plan
function planDe(key) {
    const base = JSON.parse(JSON.stringify(curriculums[key]));
    const lic = licActiva(key);
    if (!lic) return base;
    const extra = JSON.parse(JSON.stringify(curriculums[lic.key]));
    const ids = new Set([...base, ...extra].map(c => c.id));
    extra.forEach(c => {
        c.reqs = c.reqs.filter(r => ids.has(r));
        c.coreqs = c.coreqs.filter(r => ids.has(r));
    });
    return [...base, ...extra];
}
// El progreso de la licenciatura se guarda aparte, así sobrevive al cambio de énfasis
const idsLic = (licKey) => new Set(curriculums[licKey].map(c => c.id));
const esDeLic = (c, ids) => ids.has(c.id.replace(/_R\d+$/, ''));

// Clave del grupo ('forestal', 'diseno', ...) o null si la carrera no tiene énfasis
function grupoEnfasis(key) {
    return Object.keys(ENFASIS).find(g => g === key || ENFASIS[g].opciones.some(o => o.key === key)) || null;
}
function datosEnfasis(key) {
    const g = grupoEnfasis(key);
    return g ? ENFASIS[g].opciones.find(o => o.key === key) || null : null;
}
function otrosEnfasis() {
    const g = grupoEnfasis(currentMajor);
    return g && datosEnfasis(currentMajor) ? ENFASIS[g].opciones.filter(o => o.key !== currentMajor) : [];
}
// Cursos del plan que no son comunes, y último bloque antes de que los énfasis se separen
function cursosPropios(key) {
    const comunes = new Set(curriculums[grupoEnfasis(key)].map(c => c.id));
    return curriculums[key].filter(c => !comunes.has(c.id));
}
function bloqueBifurcacion(key) {
    const g = grupoEnfasis(key);
    return Math.min(...ENFASIS[g].opciones.flatMap(o => cursosPropios(o.key).map(c => c.block))) - 1;
}

// Actualiza los botones de énfasis en el HUD según la carrera activa
function renderEnfasisBtn() {
    const btnE = document.getElementById('btnEnfasis');
    const btnO = document.getElementById('btnOtroEnfasis');
    if (!btnE || !btnO) return;

    const activo = datosEnfasis(currentMajor);
    const otros  = otrosEnfasis();

    const btnL = document.getElementById('btnLicenciatura');
    const lic  = licActiva(currentMajor);
    btnL.style.display = grupoLic(currentMajor) ? 'flex' : 'none';
    btnL.querySelector('span').textContent = lic ? `LIC. ${lic.corto}` : 'LICENCIATURA';
    btnL.title = lic ? `Licenciatura activa: ${lic.nombre} · Clic para cambiar` : 'Agregá la licenciatura a tu plan';

    btnE.style.display = grupoEnfasis(currentMajor) ? 'flex' : 'none';
    btnO.style.display = activo ? 'flex' : 'none';

    btnE.querySelector('span').textContent = activo ? `${activo.corto} ÉNFASIS` : 'ÉNFASIS';
    btnE.title = activo ? `Énfasis activo: ${activo.nombre} · Clic para cambiar` : 'Seleccioná tu énfasis';
    if (activo) {
        btnO.querySelector('span').textContent = otros.length === 1 ? `${otros[0].corto} VER` : 'OTROS VER';
        btnO.title = `Ver cursos de: ${otros.map(o => o.nombre).join(', ')}`;
    }
}

// Abre el modal para seleccionar o cambiar el énfasis
function openEnfasisModal() {
    const g = grupoEnfasis(currentMajor);
    if (!g) return;
    const activo = datosEnfasis(currentMajor);

    const opciones = ENFASIS[g].opciones.map(o => {
        const es = activo?.key === o.key;
        return `
            <div onclick="selectEnfasis('${o.key}')" style="background:#0d0c0f; border:2px solid ${es ? o.color : '#333'};
                    border-left:4px solid ${o.color}; border-radius:8px; padding:18px; cursor:pointer;
                    display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:700; color:#e5e7eb; font-size:1.05rem;">${o.nombre}</span>
                ${es ? `<span style="background:${o.color}; color:#000; font-size:0.7rem; padding:2px 8px; border-radius:10px; font-weight:700;">ACTIVO</span>` : ''}
            </div>`;
    }).join('');

    const modal         = document.createElement('div');
    modal.id            = 'enfasisModal';
    modal.className     = 'modal-overlay';
    modal.style.cssText = 'display:flex; z-index:5000;';
    modal.onclick       = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="modal-content" style="width:520px;">
            <div class="modal-header">
                <div class="modal-title-code" style="color:#5ff1c0;">${ENFASIS[g].titulo}</div>
                <div class="modal-title-name">Seleccioná tu énfasis</div>
            </div>
            <div class="modal-body" style="gap:16px;">
                <div style="background:rgba(59,130,246,0.08); border:1px solid rgba(59,130,246,0.2);
                            border-radius:6px; padding:12px; font-size:0.88rem; color:var(--text-dim);">
                    El progreso de los cursos comunes se conserva al cambiar de énfasis.
                    Los cursos propios de cada énfasis se guardan por separado.
                </div>
                <div style="display:flex; flex-direction:column; gap:12px;">
                    ${opciones}
                    ${activo ? `
                    <div onclick="selectEnfasis('${g}')"
                         style="background:#141a23; border:1px dashed #2c3848; border-radius:8px; padding:12px; cursor:pointer; text-align:center;">
                        <span style="color:var(--text-dim); font-size:0.85rem;">✕ Quitar énfasis · volver al plan común</span>
                    </div>` : ''}
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn-modal btn-cancel" onclick="document.getElementById('enfasisModal').remove()">Cancelar</button>
            </div>
        </div>`;

    document.body.appendChild(modal);
}

function openLicModal() {
    const g = grupoLic(currentMajor);
    if (!g) return;
    const activa = licActiva(currentMajor);

    const opciones = LICENCIATURA[g].map(o => {
        const es = activa?.key === o.key;
        return `
            <div onclick="selectLic('${o.key}')" style="background:#0d0c0f; border:2px solid ${es ? o.color : '#333'};
                    border-left:4px solid ${o.color}; border-radius:8px; padding:18px; cursor:pointer;
                    display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:700; color:#e5e7eb; font-size:1.05rem;">${o.nombre}</span>
                ${es ? `<span style="background:${o.color}; color:#000; font-size:0.7rem; padding:2px 8px; border-radius:10px; font-weight:700;">ACTIVA</span>` : ''}
            </div>`;
    }).join('');

    const modal         = document.createElement('div');
    modal.id            = 'licModal';
    modal.className     = 'modal-overlay';
    modal.style.cssText = 'display:flex; z-index:5000;';
    modal.onclick       = (e) => { if (e.target === modal) modal.remove(); };
    modal.innerHTML = `
        <div class="modal-content" style="width:520px;">
            <div class="modal-header">
                <div class="modal-title-code" style="color:#5ff1c0;">${ENFASIS[g]?.titulo || MAJOR_TITLES[g] || ''}</div>
                <div class="modal-title-name">Licenciatura</div>
            </div>
            <div class="modal-body" style="gap:12px;">
                ${opciones}
                ${activa ? `
                <div onclick="selectLic('')" style="background:#141a23; border:1px dashed #2c3848; border-radius:8px; padding:12px; cursor:pointer; text-align:center;">
                    <span style="color:var(--text-dim); font-size:0.85rem;">✕ Quitar licenciatura · solo bachillerato</span>
                </div>` : ''}
            </div>
            <div class="modal-footer">
                <button class="btn-modal btn-cancel" onclick="document.getElementById('licModal').remove()">Cancelar</button>
            </div>
        </div>`;
    document.body.appendChild(modal);
}

function selectLic(licKey) {
    document.getElementById('licModal')?.remove();
    const g = grupoLic(currentMajor);
    if (!g) return;

    saveToLocal();
    if (licKey) localStorage.setItem(`TecPlanner_Lic_${g}`, licKey);
    else localStorage.removeItem(`TecPlanner_Lic_${g}`);

    coursesDB = planDe(currentMajor);
    loadFromLocal();
    cargarProgresoLic();
    if (!coursesDB.some(c => String(c.userSem) === String(activeFilterSemester))) activeFilterSemester = null;
    renderGrid();
    renderButtons();
    setTimeout(drawConnections, 150);
    setTimeout(drawConnections, 700);
    updateStats(activeFilterSemester);
    renderEnfasisBtn();
    if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();
}

// Cambia al énfasis indicado, migrando el progreso de los cursos comunes
function selectEnfasis(majorKey) {
    document.getElementById('enfasisModal')?.remove();

    const progresoActual = JSON.parse(JSON.stringify(coursesDB));

    localStorage.setItem('TecPlanner_ActiveMajor', majorKey);
    currentMajor = majorKey;
    coursesDB    = planDe(majorKey);

    const savedData = localStorage.getItem(`TecPlanner_Data_${majorKey}`);
    if (savedData) {
        // Ya había progreso guardado en este énfasis: restaurarlo
        const parsedSaved = JSON.parse(savedData);
        const savedList    = Array.isArray(parsedSaved) ? parsedSaved : (parsedSaved.courses || []);
        applySavedCourses(savedList);
    } else {
        // Primera vez en este énfasis: migrar cursos comunes del anterior
        progresoActual.forEach(anterior => {
            const c = coursesDB.find(x => x.id === anterior.id);
            if (c) { c.userSem = anterior.userSem; c.status = anterior.status; c.grade = anterior.grade; c.prof = anterior.prof; }
        });
    }
    cargarProgresoLic();

    const title = MAJOR_TITLES[majorKey] || majorKey.toUpperCase();
    document.getElementById('hudTitle').innerText = `${universidadDe(majorKey)} · ${title}`;

    saveToLocal();
    renderGrid();
    renderButtons();
    setTimeout(drawConnections, 150);
    setTimeout(drawConnections, 700);
    updateStats(activeFilterSemester);
    renderEnfasisBtn();

    if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();
}

// Muestra el panel comparativo del otro énfasis (sin cambiar al activo)
function openOtroEnfasisPanel(key) {
    const otros   = otrosEnfasis();
    const otroKey = typeof key === 'string' ? key : otros[0]?.key;
    if (!otroKey) return;

    const otroNombre = datosEnfasis(otroKey).nombre;
    const propiosIds = new Set(cursosPropios(otroKey).map(c => c.id));
    const otroPlan   = JSON.parse(JSON.stringify(curriculums[otroKey]));

    // Cargar progreso guardado del otro énfasis si existe
    const savedData = localStorage.getItem(`TecPlanner_Data_${otroKey}`);
    if (savedData) {
        const parsedSaved = JSON.parse(savedData);
        const savedList    = Array.isArray(parsedSaved) ? parsedSaved : (parsedSaved.courses || []);
        savedList.forEach(saved => {
            const c = otroPlan.find(x => x.id === saved.id);
            if (c) { c.userSem = saved.userSem; c.status = saved.status; c.grade = saved.grade; }
        });
    }

    const exclusivos = otroPlan.filter(c => propiosIds.has(c.id));
    const bloques    = {};
    exclusivos.forEach(c => {
        if (!bloques[c.block]) bloques[c.block] = [];
        bloques[c.block].push(c);
    });

    const statusColor = (s) => s === 'aprobado' ? '#10b981' : s === 'cursando' ? '#06b6d4' : '#555';
    const statusLabel = (s) => s === 'aprobado' ? '✅ Aprobado' : s === 'cursando' ? 'Cursando' : '⬜ Pendiente';

    const totalCreds = otroPlan.reduce((s, c) => s + c.cred, 0);
    const exclCreds  = exclusivos.reduce((s, c) => s + c.cred, 0);
    const aprobCreds = exclusivos.filter(c => c.status === 'aprobado').reduce((s, c) => s + c.cred, 0);

    let tablasHtml = '';
    Object.keys(bloques).sort((a, b) => a - b).forEach(blk => {
        tablasHtml += `
            <div style="margin-bottom:16px;">
                <div style="font-size:0.75rem; color:var(--accent); text-transform:uppercase;
                            letter-spacing:1px; font-weight:700; margin-bottom:8px; padding-left:4px;">Bloque ${blk}</div>
                <div style="background:#141a23; border:1px solid #2c3848; border-radius:6px; overflow:hidden;">`;
        bloques[blk].forEach((c, i) => {
            const borderTop = i > 0 ? 'border-top:1px solid #1a1a1a;' : '';
            tablasHtml += `
                <div style="display:grid; grid-template-columns:1fr 40px 80px 100px; gap:8px; align-items:center; padding:10px 14px; ${borderTop}">
                    <div>
                        <div style="font-size:0.72rem; color:var(--accent); font-weight:700;">${c.id}</div>
                        <div style="font-size:0.88rem; color:#e5e7eb;">${c.name}</div>
                    </div>
                    <div style="text-align:center; font-size:0.8rem; color:#555;">${c.cred} cr</div>
                    <div style="text-align:center; font-size:0.75rem; color:#555;">Bloque ${c.block}</div>
                    <div style="text-align:right; font-size:0.78rem; color:${statusColor(c.status || 'pendiente')};">${statusLabel(c.status || 'pendiente')}</div>
                </div>`;
        });
        tablasHtml += `</div></div>`;
    });

    const modal         = document.createElement('div');
    modal.id            = 'otroEnfasisModal';
    modal.className     = 'modal-overlay';
    modal.style.cssText = 'display:flex; z-index:5000;';
    modal.onclick       = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="modal-content" style="width:600px; height:88vh; display:flex; flex-direction:column; overflow:hidden;">
            <div class="modal-header">
                <div>
                    <div class="modal-title-code" style="color:#555;">COMPARACIÓN DE ÉNFASIS</div>
                    <div class="modal-title-name" style="font-size:1.3rem;">${otroNombre}</div>
                </div>
                <button onclick="document.getElementById('otroEnfasisModal').remove()"
                        style="background:none; border:none; color:var(--text-dim); font-size:1.5rem; cursor:pointer; line-height:1; padding:0 4px;">×</button>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:1px; background:#19212c; border-bottom:1px solid #2c3848;">
                <div style="background:#141a23; padding:14px; text-align:center;">
                    <div style="font-size:1.4rem; font-weight:700; color:#e5e7eb;">${totalCreds}</div>
                    <div style="font-size:0.7rem; color:#555; text-transform:uppercase; margin-top:2px;">Créditos totales</div>
                </div>
                <div style="background:#141a23; padding:14px; text-align:center;">
                    <div style="font-size:1.4rem; font-weight:700; color:var(--accent);">${exclCreds}</div>
                    <div style="font-size:0.7rem; color:#555; text-transform:uppercase; margin-top:2px;">Créditos exclusivos</div>
                </div>
                <div style="background:#141a23; padding:14px; text-align:center;">
                    <div style="font-size:1.4rem; font-weight:700; color:#5ff1c0;">${aprobCreds}</div>
                    <div style="font-size:0.7rem; color:#555; text-transform:uppercase; margin-top:2px;">Aprobados en este énfasis</div>
                </div>
            </div>
            <div style="overflow-y:auto; flex:1; min-height:0; padding:20px 28px;">
                <div style="font-size:0.78rem; color:#555; margin-bottom:16px; padding:10px 12px;
                            background:#141a23; border-radius:6px; border:1px dashed #2c3848;">
                    Mostrando solo los cursos propios de este énfasis.
                    Los comunes ya los ves en tu árbol principal.
                </div>
                ${otros.length > 1 ? `<div style="display:flex; gap:8px; margin-bottom:14px;">${otros.map(o =>
                    `<button class="btn-modal ${o.key === otroKey ? 'btn-confirm' : 'btn-cancel'}"
                        onclick="document.getElementById('otroEnfasisModal').remove(); openOtroEnfasisPanel('${o.key}')">${o.corto}</button>`).join('')}</div>` : ''}
                ${tablasHtml}
            </div>
            <div class="modal-footer" style="flex-direction:column; gap:10px;">
                <div style="font-size:0.82rem; color:var(--text-dim); text-align:center;">¿Querés cambiar a este énfasis?</div>
                <div style="display:flex; gap:12px; width:100%;">
                    <button class="btn-modal btn-cancel" onclick="document.getElementById('otroEnfasisModal').remove()">Cerrar</button>
                    <button class="btn-modal btn-confirm"
                            onclick="document.getElementById('otroEnfasisModal').remove(); selectEnfasis('${otroKey}')">
                        Cambiar a este énfasis
                    </button>
                </div>
            </div>
        </div>`;

    document.body.appendChild(modal);
}

// Construye la columna visual de bifurcación forestal (entre bloque 5 y 6)
function buildEnfasisColumn() {
    const col        = document.createElement('div');
    col.className    = 'semester-column';
    col.id           = 'enfasisColumn';
    col.style.cssText = 'min-width:160px; justify-content:center; align-items:center;';

    const g      = grupoEnfasis(currentMajor);
    const activo = datosEnfasis(currentMajor);
    const color  = activo ? activo.color : 'var(--accent)';
    const boton  = (texto, accion, c) =>
        `<button onclick="${accion}" style="background:transparent; border:1px solid ${c}; color:${c}; padding:7px 10px;
                 border-radius:6px; cursor:pointer; font-weight:700; font-size:0.75rem; width:100%;">${texto}</button>`;

    col.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; gap:12px; padding:20px 10px; position:sticky; top:40px;">
            <div style="width:2px; height:40px; background:${color};"></div>
            <div style="border:2px solid ${color}; border-radius:12px; padding:18px 14px; text-align:center; min-width:140px;">
                <div style="font-size:0.7rem; color:#555; text-transform:uppercase; letter-spacing:1px; margin-bottom:6px;">
                    ${activo ? 'Énfasis activo' : 'Bifurcación'}
                </div>
                <div style="font-weight:700; color:${color}; font-size:0.85rem; margin-bottom:12px; line-height:1.3;">
                    ${activo ? activo.nombre : 'Seleccioná tu énfasis'}
                </div>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${activo
                        ? boton('Cambiar', 'openEnfasisModal()', activo.color)
                        : ENFASIS[g].opciones.map(o => boton(o.corto, `selectEnfasis('${o.key}')`, o.color)).join('')}
                </div>
            </div>
            <div style="width:2px; height:40px; background:${color};"></div>
        </div>`;

    return col;
}


// =============================================================================
// 10. PERFIL ACADÉMICO (character sheet)
// =============================================================================

// Abre o cierra el panel lateral de perfil académico
function toggleCharacterSheet() {
    const sheet = document.getElementById('characterSheet');
    sheet.classList.toggle('open');
    if (sheet.classList.contains('open')) updateCharacterSheet();
}

// Recalcula y renderiza todo el contenido del perfil académico
function updateCharacterSheet() {
    let totalCreds = 0, sumGrades = 0;
    coursesDB.forEach(c => {
        if (c.status === 'aprobado' && c.grade && !isNaN(c.grade) && c.grade.toString().trim() !== '') {
            const gradeNum = parseFloat(c.grade);
            totalCreds += c.cred;
            sumGrades  += gradeNum * c.cred;
        }
    });
    document.getElementById('pondGeneral').innerText = totalCreds > 0 ? (sumGrades / totalCreds).toFixed(2) : '0.00';

    updateProgressDashboard();
    renderQuestLog();
}

// Retorna el color correspondiente a una nota numérica
function getGradeColor(grade) {
    if (grade >= 90) return '#10b981';
    if (grade >= 80) return '#34d399';
    if (grade >= 70) return '#fbbf24';
    if (grade >= 60) return '#fb923c';
    return '#ef4444';
}

// Actualiza la barra de progreso y el gráfico de barras de créditos por semestre
function updateProgressDashboard() {
    const totalCreds    = coursesDB.filter(c => !c.isRetry).reduce((sum, c) => sum + c.cred, 0);
    const approvedCreds = coursesDB.filter(c => c.status === 'aprobado').reduce((sum, c) => sum + c.cred, 0);
    const percentage      = ((approvedCreds / totalCreds) * 100).toFixed(1);

    const bar = document.getElementById('totalProgress');
    if (bar) bar.style.width = `${percentage}%`;

    const stats = document.getElementById('progressStats');
    if (stats) stats.innerText = `${approvedCreds} / ${totalCreds} créditos (${percentage}%)`;

    // Gráfico de barras de créditos por semestre
    const semesterData = {};
    coursesDB.forEach(c => {
        if (hasSem(c.userSem)) {
            if (!semesterData[c.userSem]) semesterData[c.userSem] = 0;
            semesterData[c.userSem] += c.cred;
        }
    });

    const chartContainer = document.getElementById('semesterChart');
    if (!chartContainer) return;
    chartContainer.innerHTML = '';

    Object.keys(semesterData).sort((a, b) => a - b).forEach(sem => {
        const credits    = semesterData[sem];
        const maxCredits = Math.max(...Object.values(semesterData));
        const height     = (credits / maxCredits) * 100;

        const bar = document.createElement('div');
        bar.className  = 'chart-bar';
        bar.style.height = `${height}%`;
        bar.innerHTML  = `<div class="chart-bar-value">${credits}</div><div class="chart-bar-label">S${sem}</div>`;
        bar.title      = `Semestre ${sem}: ${credits} créditos`;
        chartContainer.appendChild(bar);
    });
}

// Cambia la vista del quest log entre el plan del usuario y el plan oficial TEC
function switchQuestLogView(view) {
    questLogView = view;
    document.getElementById('tabUserPlan').classList.toggle('active',    view === 'user');
    document.getElementById('tabOriginalPlan').classList.toggle('active', view === 'original');
    renderQuestLog();
}

// Renderiza el historial de cursos (quest log) en el perfil
function renderQuestLog() {
    const logContainer = document.getElementById('questLogContainer');
    let html = '';

    if (questLogView === 'user') {
        const sems = {};
        coursesDB.forEach(c => {
            if (hasSem(c.userSem)) {
                if (!sems[c.userSem]) sems[c.userSem] = [];
                sems[c.userSem].push(c);
            }
        });

        const sortedSems = Object.keys(sems).sort((a, b) => parseFloat(a) - parseFloat(b));

        if (sortedSems.length === 0) {
            html = `
                <div style="text-align: center; padding: 40px; color: var(--text-dim);">
                    <div style="font-size: 3rem; margin-bottom: 10px;"></div>
                    <div style="font-size: 1.1rem; margin-bottom: 5px;">No hay cursos planificados</div>
                    <div style="font-size: 0.9rem;">Haz click en un curso y asigna un semestre</div>
                </div>`;
        } else {
            sortedSems.forEach(semNum => {
                const cursos   = sems[semNum];
                const semInt   = Math.floor(parseFloat(semNum));
                const isVerano = parseFloat(semNum) % 1 !== 0;
                const semName  = isVerano ? `Verano ${semInt}` : `Semestre ${semInt}`;

                const totalCreds  = cursos.reduce((s, c) => s + c.cred, 0);
                const conNota     = cursos.filter(c => c.status === 'aprobado' && c.grade && c.grade.toString().trim() !== '');
                const credConNota = conNota.reduce((s, c) => s + c.cred, 0);
                const sumaPond    = conNota.reduce((s, c) => s + parseFloat(c.grade) * c.cred, 0);
                const hayProm     = credConNota > 0;
                const promedio    = hayProm ? sumaPond / credConNota : null;

                html += `<div class="ql-semester">`;
                html += `
                    <div class="ql-sem-title" style="display:flex; justify-content:space-between; align-items:center;
                                background: ${isVerano ? 'rgba(255, 107, 53, 0.1)' : 'rgba(126,166,217, 0.05)'};
                                border-left: 3px solid ${isVerano ? '#ff6b35' : 'var(--accent)'};">
                        <span>${semName}</span>
                        <span style="display:flex; gap:10px; align-items:center; font-size:0.75rem; color:var(--text-dim); font-weight:600;">
                            <span>${cursos.length} curso${cursos.length !== 1 ? 's' : ''}</span>
                            <span>${totalCreds} cr</span>
                            <span style="color:${hayProm ? getGradeColor(promedio) : '#555'}; font-weight:700; font-size:0.95rem;">
                                ${hayProm ? promedio.toFixed(2) : '—'}
                            </span>
                        </span>
                    </div>`;
                cursos.forEach(c => {
                    let gradeClass = 'none', gradeText = '-';
                    if (c.grade && c.grade.toString().trim() !== '') {
                        gradeText  = parseFloat(c.grade).toFixed(0);
                        gradeClass = parseFloat(c.grade) >= 70 ? 'good' : 'bad';
                    }
                    html += `<div class="ql-course"><span>${c.id} - ${c.name}</span><span class="ql-grade ${gradeClass}">${gradeText}</span></div>`;
                });
                html += `</div>`;
            });
        }

    } else {
        // Vista del plan oficial TEC: agrupado por bloque
        const blocks = {};
        coursesDB.forEach(c => {
            if (!blocks[c.block]) blocks[c.block] = [];
            blocks[c.block].push(c);
        });

        Object.keys(blocks).sort((a, b) => parseInt(a) - parseInt(b)).forEach(blockNum => {
            html += `<div class="ql-semester">`;
            html += `<div class="ql-sem-title" style="background: rgba(59, 130, 246, 0.05); border-left: 3px solid #3b82f6;">Bloque ${blockNum} (TEC)</div>`;
            blocks[blockNum].forEach(c => {
                const userSemText = hasSem(c.userSem) ? `<span style="color: var(--accent); font-size: 0.75rem; margin-left: 8px;">(Planeado: S${c.userSem})</span>` : '';
                let gradeClass = 'none', gradeText = '-';
                if (c.grade && c.grade.toString().trim() !== '') {
                    gradeText  = parseFloat(c.grade).toFixed(0);
                    gradeClass = parseFloat(c.grade) >= 70 ? 'good' : 'bad';
                }
                html += `<div class="ql-course"><span>${c.id} - ${c.name} ${userSemText}</span><span class="ql-grade ${gradeClass}">${gradeText}</span></div>`;
            });
            html += `</div>`;
        });
    }

    logContainer.innerHTML = html;
}


// =============================================================================
// 11. PROMEDIO PONDERADO (modal detallado)
// =============================================================================

// Abre el modal con el desglose completo del promedio ponderado por semestre
function openPondModal() {
    const sems = {};
    coursesDB.forEach(c => {
        if (!c.userSem) return;
        if (!sems[c.userSem]) sems[c.userSem] = [];
        sems[c.userSem].push(c);
    });

    const semKeys = Object.keys(sems).sort((a, b) => parseFloat(a) - parseFloat(b));
    const body    = document.getElementById('pondModalBody');

    if (semKeys.length === 0) {
        body.innerHTML = `
            <div style="text-align:center; padding:50px 20px; color:var(--text-dim);">
                <div style="font-size:3rem; margin-bottom:12px;"></div>
                <div style="font-size:1.1rem;">No hay cursos planificados aún.</div>
            </div>`;
        document.getElementById('pondModalTotal').textContent = '—';
        document.getElementById('pondModal').classList.add('open');
        return;
    }

    let globalCreds = 0, globalSum = 0;
    let html = '';

    semKeys.forEach(sem => {
        const courses       = sems[sem];
        const totalCredsSem = courses.reduce((s, c) => s + c.cred, 0);
        const conNota       = courses.filter(c =>
            c.status === 'aprobado' && c.grade !== undefined && c.grade !== null && c.grade.toString().trim() !== '');
        const credConNota   = conNota.reduce((s, c) => s + c.cred, 0);
        const sumPond       = conNota.reduce((s, c) => s + parseFloat(c.grade) * c.cred, 0);
        const hayProm       = credConNota > 0;
        const promSem       = hayProm ? sumPond / credConNota : null;

        if (hayProm) { globalCreds += credConNota; globalSum += sumPond; }

        const isSummer = parseFloat(sem) % 1 !== 0;
        const semLabel = isSummer ? `Verano ${Math.floor(parseFloat(sem))}` : `Semestre ${sem}`;

        html += `<div class="pond-sem-block">
            <div class="pond-sem-header">
                <span class="pond-sem-name">${semLabel}
                    <span style="font-size:0.75rem; color:#555; font-weight:400; margin-left:8px;">${totalCredsSem} cr totales</span>
                </span>
                <span class="pond-sem-avg" style="color:${hayProm ? gradeColor(promSem) : '#555'};">
                    ${hayProm ? promSem.toFixed(2) : '—'}
                </span>
            </div>
            <div class="pond-course-row" style="background:#141a23; border-top:1px solid #2c3848;">
                <span class="pond-col-header">Curso</span>
                <span class="pond-col-header" style="text-align:center;">Cr</span>
                <span class="pond-col-header" style="text-align:center;">Peso %</span>
                <span class="pond-col-header" style="text-align:center;">Nota</span>
                <span class="pond-col-header" style="text-align:right;">Aporte</span>
            </div>`;

        courses.forEach(c => {
            const peso      = totalCredsSem > 0 ? (c.cred / totalCredsSem * 100) : 0;
            const tieneNota = c.status === 'aprobado' && c.grade !== undefined && c.grade !== null && c.grade.toString().trim() !== '';

            if (tieneNota) {
                const nota   = parseFloat(c.grade);
                const aporte = nota * c.cred / credConNota;
                html += `<div class="pond-course-row">
                    <span class="pond-col-name" title="${c.name}">${c.id} · ${c.name}</span>
                    <span class="pond-col-cred">${c.cred}</span>
                    <span class="pond-col-peso">${peso.toFixed(1)}%</span>
                    <span class="pond-col-nota" style="color:${gradeColor(nota)};">${nota.toFixed(0)}</span>
                    <span class="pond-col-aporte">${aporte.toFixed(2)} pts</span>
                </div>`;
            } else {
                const dimStyle  = c.status !== 'aprobado' ? 'opacity:0.8;' : 'opacity:0.9;';
                const statusTag = c.status === 'cursando'
                    ? `<span style="font-size:0.68rem; color:var(--status-cursando); margin-left:6px;">cursando</span>`
                    : c.status === 'pendiente'
                    ? `<span style="font-size:0.68rem; color:#555; margin-left:6px;">pendiente</span>`
                    : `<span style="font-size:0.68rem; color:#555; margin-left:6px;">sin nota</span>`;
                html += `<div class="pond-course-row" style="${dimStyle}">
                    <span class="pond-col-name" title="${c.name}">${c.id} · ${c.name} ${statusTag}</span>
                    <span class="pond-col-cred">${c.cred}</span>
                    <span class="pond-col-peso">${peso.toFixed(1)}%</span>
                    <span class="pond-col-nota" style="color:#555;">—</span>
                    <span class="pond-col-aporte" style="color:#555;">—</span>
                </div>`;
            }
        });

        html += `</div>`;
    });

    body.innerHTML = html;

    const total   = globalCreds > 0 ? (globalSum / globalCreds).toFixed(2) : '—';
    const totalEl = document.getElementById('pondModalTotal');
    totalEl.textContent = total;
    totalEl.style.color = globalCreds > 0 ? gradeColor(parseFloat(total)) : '#555';
    document.getElementById('pondModal').classList.add('open');
}

// Cierra el modal de promedio ponderado
function closePondModal() {
    document.getElementById('pondModal').classList.remove('open');
}

// Retorna el color de una nota para el modal de ponderado (usa escala más fina)
function gradeColor(g) {
    if (g >= 90) return '#10b981';
    if (g >= 80) return '#34d399';
    if (g >= 70) return '#fbbf24';
    if (g >= 60) return '#fb923c';
    return '#ef4444';
}


// =============================================================================
// 12. CARGA MASIVA DE NOTAS
// =============================================================================

// Abre el modal de carga masiva para los cursos en estado "cursando"
function openBulkGrades() {
    const cursando  = coursesDB.filter(c => c.status === 'cursando');
    const body      = document.getElementById('bulkGradesBody');
    const subtitle  = document.getElementById('bulkGradesSubtitle');

    if (cursando.length === 0) {
        body.innerHTML  = `
            <div style="text-align:center; padding: 40px; color: var(--text-dim);">
                <div style="font-size: 3rem; margin-bottom: 12px;"></div>
                <div style="font-size: 1.1rem;">No hay cursos marcados como <strong style="color: var(--status-cursando);">Cursando</strong>.</div>
            </div>`;
        subtitle.innerText = 'Sin cursos activos';
        document.getElementById('bulkGradesModal').style.display = 'flex';
        return;
    }

    subtitle.innerText = `${cursando.length} curso${cursando.length !== 1 ? 's' : ''} activo${cursando.length !== 1 ? 's' : ''}`;

    // Agrupar por semestre
    const groups = {};
    cursando.forEach(c => {
        const key = c.userSem ? `S${c.userSem}` : 'Sin semestre';
        if (!groups[key]) groups[key] = [];
        groups[key].push(c);
    });

    let html = '';
    Object.keys(groups).sort().forEach(key => {
        html += `<div style="font-size: 0.75rem; color: var(--accent); text-transform: uppercase;
                             letter-spacing: 1px; font-weight: 700; margin: 4px 0 8px 0;">${key}</div>`;
        groups[key].forEach(c => {
            html += `
                <div style="display: flex; align-items: center; gap: 12px;
                            background: #141a23; border: 1px solid #2c3848; border-left: 3px solid var(--status-cursando);
                            border-radius: 6px; padding: 12px 14px; margin-bottom: 8px;">
                    <div style="flex: 1; min-width: 0;">
                        <div style="font-size: 0.72rem; color: var(--accent); font-weight: 700;">${c.id}</div>
                        <div style="font-size: 0.9rem; color: #e5e7eb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${c.name}</div>
                        <div style="font-size: 0.72rem; color: #555; margin-top: 2px;">${c.cred} créditos</div>
                    </div>
                    <input type="number" id="bulk_${c.id}" value="${c.grade || ''}"
                           min="0" max="100" step="0.1" placeholder="0–100"
                           style="width: 90px; background: #19212c; border: 1px solid #2c3848; color: #e5e7eb;
                                  padding: 10px; border-radius: 6px; font-family: 'Inter', system-ui, sans-serif;
                                  font-size: 1.1rem; text-align: center;"
                           oninput="highlightBulkInput(this)">
                </div>`;
        });
    });

    body.innerHTML = html;
    document.getElementById('bulkGradesModal').style.display = 'flex';
}

// Colorea el borde del input de nota según si aprueba o reprueba
function highlightBulkInput(input) {
    const val = parseFloat(input.value);
    if (isNaN(val) || input.value.trim() === '') {
        input.style.borderColor = '#444'; input.style.color = '#fff';
    } else if (val >= 70) {
        input.style.borderColor = 'var(--status-aprobado)'; input.style.color = '#4ade80';
    } else {
        input.style.borderColor = 'var(--anomaly)'; input.style.color = '#f87171';
    }
}

// Guarda todas las notas ingresadas en el modal masivo
function saveBulkGrades() {
    const cursando = coursesDB.filter(c => c.status === 'cursando');
    let changed    = 0;

    cursando.forEach(c => {
        const input = document.getElementById(`bulk_${c.id}`);
        if (!input) return;
        const val = input.value.trim();
        if (val === '') { c.grade = null; changed++; return; }
        const nota = parseFloat(val);
        if (isNaN(nota)) return;
        c.grade = nota;
        if (nota >= 70) c.status = 'aprobado';
        changed++;
    });

    if (changed === 0) { closeBulkGrades(); return; }

    saveToLocal();
    renderGrid();
    renderButtons();
    drawConnections();
    updateStats(activeFilterSemester);
    if (activeFilterSemester) filterByUserSemester(activeFilterSemester);
    if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();

    closeBulkGrades();
}

// Cierra el modal de carga masiva de notas
function closeBulkGrades() {
    document.getElementById('bulkGradesModal').style.display = 'none';
}


// =============================================================================
// 13. VISTA LISTA
// =============================================================================

// Alterna entre la vista de árbol y la vista de lista
function toggleViewMode() {
    const gameArea = document.querySelector('.game-area');
    const listView = document.getElementById('listView');
    const btn      = document.getElementById('btnViewMode');

    if (viewMode === 'tree') {
        viewMode               = 'list';
        gameArea.style.display = 'none';
        listView.style.display = 'block';
        btn.querySelector('span').textContent = 'Árbol';
        renderListView();
    } else {
        viewMode               = 'tree';
        gameArea.style.display = 'block';
        listView.style.display = 'none';
        btn.querySelector('span').textContent = 'Lista';
    }
}

// Inicializa la vista de lista: pobla el select de semestres y dibuja la tabla
function renderListView() {
    const filterSem  = document.getElementById('listFilterSem');
    const semesters  = [...new Set(coursesDB.map(c => c.userSem).filter(s => s !== null && s !== undefined))].sort((a, b) => a - b);

    filterSem.innerHTML = '<option value="all">Todos los Semestres</option>';
    semesters.forEach(sem => {
        const isSummer = sem % 1 !== 0;
        const label    = isSummer ? `Verano ${Math.floor(sem)}` : `Semestre ${sem}`;
        filterSem.innerHTML += `<option value="${sem}">${label}</option>`;
    });

    updateListTable();
}

// Redibuja la tabla de lista con los filtros actuales
function updateListTable() {
    const body     = document.getElementById('listBody');
    const filtered = filterListViewData();

    if (filtered.length === 0) {
        body.innerHTML = `
            <div style="text-align: center; padding: 60px; color: var(--text-dim);">
                <div style="font-size: 3rem; margin-bottom: 15px;"></div>
                <div style="font-size: 1.2rem; font-weight: 700;">No se encontraron cursos</div>
                <div style="margin-top: 8px; font-size: 0.9rem;">Intenta con otros filtros</div>
            </div>`;
        return;
    }

    const groups = {};
    filtered.forEach(c => {
        const key = hasSem(c.userSem) ? c.userSem : 'none';
        if (!groups[key]) groups[key] = [];
        groups[key].push(c);
    });

    const semKeys = Object.keys(groups).filter(k => k !== 'none').sort((a, b) => parseFloat(a) - parseFloat(b));
    if (groups['none']) semKeys.push('none');

    let html = '';
    semKeys.forEach(key => {
        const cursos    = groups[key];
        const isNone    = key === 'none';
        const isVerano  = !isNone && parseFloat(key) % 1 !== 0;
        const semLabel  = isNone ? 'Sin Semestre Asignado' : (isVerano ? `Verano ${Math.floor(parseFloat(key))}` : `Semestre ${key}`);

        const totalCreds  = cursos.reduce((s, c) => s + c.cred, 0);
        const aprobados   = cursos.filter(c => c.status === 'aprobado').length;
        const cursando    = cursos.filter(c => c.status === 'cursando').length;
        const conNota     = cursos.filter(c => c.status === 'aprobado' && c.grade && c.grade.toString().trim() !== '');
        const credConNota = conNota.reduce((s, c) => s + c.cred, 0);
        const promedio    = credConNota > 0 ? conNota.reduce((s, c) => s + parseFloat(c.grade) * c.cred, 0) / credConNota : null;

        html += `
        <div class="list-sem-group">
            <div class="list-sem-header" style="${isVerano ? 'border-left-color:#ff6b35;' : ''}">
                <div class="list-sem-title">
                    ${semLabel}
                    <span class="list-sem-badge">${cursos.length} curso${cursos.length !== 1 ? 's' : ''} · ${totalCreds} cr</span>
                </div>
                <div class="list-sem-meta">
                    ${aprobados > 0 ? `<span class="list-sem-pill good">✅ ${aprobados} aprobado${aprobados !== 1 ? 's' : ''}</span>` : ''}
                    ${cursando > 0 ? `<span class="list-sem-pill cursando">${cursando} cursando</span>` : ''}
                    ${promedio !== null ? `<span class="list-sem-avg" style="color:${getGradeColor(promedio)};">Prom: ${promedio.toFixed(2)}</span>` : ''}
                </div>
            </div>
            <table class="list-table">
                <thead>
                    <tr>
                        <th>Código</th><th>Nombre</th><th>Créditos</th><th>Bloque</th>
                        <th>Estado</th><th>Nota</th><th>Profesor</th><th>Modalidad</th>
                    </tr>
                </thead><tbody>`;

        cursos.forEach(c => {
            const statusClass = c.status || 'pendiente';
            const statusText  = statusClass.charAt(0).toUpperCase() + statusClass.slice(1);
            let gradeText = '-', gradeClass = '';
            if (c.grade && c.grade.toString().trim() !== '') {
                gradeText  = parseFloat(c.grade).toFixed(0);
                gradeClass = parseFloat(c.grade) >= 70 ? 'good' : 'bad';
            }
            let timingBadge = '';
            if (!isNone) {
                if (isVerano) timingBadge = `<span class="list-timing" title="Verano"></span>`;
                else if (parseFloat(key) > c.block) timingBadge = `<span class="list-timing" title="Atrasado"></span>`;
                else if (parseFloat(key) < c.block) timingBadge = `<span class="list-timing" title="Adelantado"></span>`;
            }
            html += `
            <tr onclick="openModal(coursesDB.find(x => x.id === '${c.id}'))" style="cursor: pointer;">
                <td class="list-code">${c.id}</td>
                <td>${c.name} ${timingBadge}</td>
                <td>${c.cred}</td>
                <td>${c.block}</td>
                <td><span class="list-status-badge ${statusClass}">${statusText}</span></td>
                <td><span class="list-grade ${gradeClass}">${gradeText}</span></td>
                <td>${c.prof || '-'}</td>
                <td>${c.modalidad || '-'}</td>
            </tr>`;
        });

        html += `</tbody></table></div>`;
    });

    body.innerHTML = html;
}

// Filtra los cursos de la vista lista según los controles activos
function filterListViewData() {
    const statusFilter = document.getElementById('listFilterStatus')?.value || 'all';
    const semFilter    = document.getElementById('listFilterSem')?.value    || 'all';
    const searchQuery  = document.getElementById('listSearchBox')?.value.toLowerCase() || '';

    return coursesDB.filter(c => {
        const statusMatch = statusFilter === 'all' || (c.status || 'pendiente') === statusFilter;
        const semMatch    = semFilter    === 'all' || (c.userSem !== null && c.userSem !== undefined && parseFloat(c.userSem) === parseFloat(semFilter));
        const searchMatch = searchQuery  === ''    || c.id.toLowerCase().includes(searchQuery) || c.name.toLowerCase().includes(searchQuery);
        return statusMatch && semMatch && searchMatch;
    });
}

// Dispara la actualización de la tabla cuando cambian los filtros (llamado por oninput/onchange en el HTML)
function filterListView() {
    if (viewMode === 'list') updateListTable();
}

// Exporta el plan actual a un archivo Excel (.xls)

// (La exportación a PDF/Excel vive ahora en descargas.js: menú DESCARGAR)


// =============================================================================
// 14. PLANIFICADOR ACELERADO (auto-plan de graduación más rápida)
// =============================================================================
// Método: Ruta Crítica + Holgura (CPM), igual que en gestión de proyectos.
//   1) Correquisitos se fusionan en "bloques" indivisibles.
//   2) Pase hacia adelante: para cada bloque, el semestre MÁS TEMPRANO posible
//      (sin límite de créditos), ajustado a su ventana de apertura real.
//   3) El máximo de eso = piso teórico de la carrera.
//   4) Pase hacia atrás desde ese piso: el semestre MÁS TARDÍO posible sin
//      atrasar nada. Holgura = diferencia entre ambos.
//   5) Reparto real: los de holgura 0 (cuellos de botella) entran obligados
//      apenas se puede. El resto rellena hasta el tope, priorizando primero
//      menor holgura restante y de segundo criterio cuánto desbloquean.
// Electivas/optativas/actividades quedan ancladas en su semestre actual (no
// se replanifican, pero sí cuentan créditos). El usuario puede además marcar
// cursos pendientes normales para "conservar" tal cual (ej. un verano ya
// armado a mano). El Trabajo Final de Graduación puede forzarse a quedar
// solo en el último semestre.

let planAceleradoResultado = null;

const PLAN_ANCLAR_ORIGINAL_REGEX = /electiv|optativ|actividad (cultural|deportiv)/i;
const PLAN_TFG_REGEX             = /trabajo final de graduaci|proyecto (final )?de graduaci/i;

// ---- utilidades de secuencia de semestres (1, 2, 2.5, 3, 4, 4.5, ...) ----
function planTipoSlot(s) {
    if (!Number.isInteger(s)) return 'verano';
    return (s % 2 === 1) ? 'sem1' : 'sem2';
}
function planNextSlot(s) {
    if (!Number.isInteger(s)) return Math.floor(s) + 1;
    return (s % 2 === 0) ? s + 0.5 : s + 1;
}
function planPrevSlot(s) {
    if (!Number.isInteger(s)) return Math.floor(s);
    return (s % 2 === 0) ? s - 1 : s - 0.5;
}
function planSiguienteSlotValido(s, tiposAceptados) {
    let cur = s, guard = 0;
    while (!tiposAceptados.has(planTipoSlot(cur)) && guard < 200) { cur = planNextSlot(cur); guard++; }
    return cur;
}
function planAnteriorSlotValido(s, tiposAceptados, limiteInferior) {
    let cur = s, guard = 0;
    while (!tiposAceptados.has(planTipoSlot(cur)) && cur > limiteInferior && guard < 200) { cur = planPrevSlot(cur); guard++; }
    return cur;
}
// Cuenta cuántos slots de un tipo ('regular' = sem1+sem2, 'verano') hay entre dos semestres, inclusive.
function planContarSlots(desde, hasta, tipoDeseado) {
    let n = 0, s = desde, guard = 0;
    while (s <= hasta + 1e-9 && guard < 400) {
        const esVerano = planTipoSlot(s) === 'verano';
        if ((tipoDeseado === 'verano' && esVerano) || (tipoDeseado === 'regular' && !esVerano)) n++;
        s = planNextSlot(s);
        guard++;
    }
    return n;
}

// Fusiona en un solo bloque los bloques (anclados + planificados) que caen en el
// mismo número de semestre. El tag "FIJO" solo se conserva si TODO el semestre
// terminó siendo cursos anclados (si se mezcló con cursos replanificados, ya no
// es 100% fijo y el tag se cae — es lo correcto).
function fusionarBloquesPorSemestre(bloques) {
    const porSlot = new Map();
    bloques.forEach(b => {
        if (!porSlot.has(b.semestre)) {
            porSlot.set(b.semestre, { semestre: b.semestre, esVerano: b.esVerano, cursos: [], creditos: 0, soloAnclado: true });
        }
        const acc = porSlot.get(b.semestre);
        acc.cursos.push(...b.cursos);
        acc.creditos += b.creditos;
        if (!b.anclado) acc.soloAnclado = false;
    });
    return [...porSlot.values()].map(acc => ({
        semestre: acc.semestre, esVerano: acc.esVerano, cursos: acc.cursos,
        creditos: acc.creditos, anclado: acc.soloAnclado
    }));
}
function tiposAperturaDeCursos(cursos) {
    const tipos = new Set();
    if (cursos.every(m => obtenerAperturaFlags(m.id).sem1))   tipos.add('sem1');
    if (cursos.every(m => obtenerAperturaFlags(m.id).sem2))   tipos.add('sem2');
    if (cursos.every(m => obtenerAperturaFlags(m.id).verano)) tipos.add('verano');
    return tipos;
}

function obtenerCursosConservablesPendientes() {
    return coursesDB
        .filter(c => (c.status || 'pendiente') === 'pendiente' && hasSem(c.userSem) && !PLAN_ANCLAR_ORIGINAL_REGEX.test(c.name))
        .sort((a, b) => parseFloat(a.userSem) - parseFloat(b.userSem) || a.id.localeCompare(b.id));
}

function openGraduationPlanner() {
    const minGuardado = localStorage.getItem('TecPlanner_PlanMinCred') || '18';
    const maxGuardado  = localStorage.getItem('TecPlanner_PlanMaxCred') || '';
    const tfgDisponible = coursesDB.some(c => PLAN_TFG_REGEX.test(c.name) && (c.status || 'pendiente') !== 'aprobado');
    const electivasPend = coursesDB.filter(c => PLAN_ANCLAR_ORIGINAL_REGEX.test(c.name) && (c.status || 'pendiente') === 'pendiente' && c.cred > 0);

    const modal = document.createElement('div');
    modal.className     = 'modal-overlay';
    modal.id            = 'planAceleradoModal';
    modal.style.cssText = 'display:flex; z-index:5000;';
    modal.onclick        = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="modal-content" style="width:680px; height:90vh; display:flex; flex-direction:column; overflow:hidden;">
            <div class="modal-header">
                <div class="modal-title-code" style="color:#5ff1c0;">PLANIFICADOR ACELERADO</div>
                <div class="modal-title-name" style="font-size:1.3rem;">Ruta más rápida (ruta crítica + holgura)</div>
            </div>
            <div class="modal-body" style="overflow-y:auto; flex:1; gap:14px; min-height:0;">
                <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:8px; padding:14px; font-size:0.85rem; color:var(--text-dim); line-height:1.5;">
                    Los cursos que son cuello de botella (no se pueden atrasar sin retrasar tu graduación) entran obligados apenas se puede. El resto rellena cada semestre priorizando lo que menos margen tiene, y de segundo criterio lo que más cosas desbloquea.
                </div>
                <div style="background:rgba(59,130,246,0.08); border:1px solid rgba(59,130,246,0.25); border-radius:8px; padding:12px 14px; font-size:0.82rem; color:#5da4f2;">
                    Las electivas y actividades culturales/deportivas quedan fijas en su semestre actual (cuentan créditos, pero no se mueven).
                    ${electivasPend.length ? `<div style="margin-top:6px; color:var(--text-dim);">${electivasPend.map(c => `${c.id} (S${c.userSem})`).join(', ')}</div>` : ''}
                </div>
                <div id="planConservarSection"></div>
                ${tfgDisponible ? `
                <label style="display:flex; align-items:center; gap:10px; cursor:pointer; background:#141a23; border:1px solid #2c3848; border-radius:8px; padding:12px 14px;">
                    <input type="checkbox" id="planSoloTFGFinal">
                    <span style="color:#e5e7eb; font-size:0.88rem;">Forzar que el <strong>último semestre</strong> sea solo el Trabajo Final de Graduación</span>
                </label>` : ''}
                <div style="display:flex; gap:14px; flex-wrap:wrap;">
                    <div class="input-group" style="flex:1; min-width:160px;">
                        <label class="input-label" style="font-size:0.8rem;">Mínimo créditos/semestre</label>
                        <input type="number" id="planMinCred" class="rpg-input" style="padding:10px; font-size:1rem;" value="${minGuardado}" min="1">
                    </div>
                    <div class="input-group" style="flex:1; min-width:160px;">
                        <label class="input-label" style="font-size:0.8rem;">Máximo créditos/semestre (opcional)</label>
                        <input type="number" id="planMaxCred" class="rpg-input" style="padding:10px; font-size:1rem;" value="${maxGuardado}" placeholder="Sin tope" min="1">
                    </div>
                </div>
                <div style="font-size:0.78rem; color:#555;">Verano: tope fijo de <strong style="color:#e5e7eb;">8 créditos</strong>, siempre se intenta llenar si acelera la carrera.</div>
                <button class="btn-modal btn-confirm" style="width:100%;" onclick="generarPlanAceleradoUI()">Generar plan</button>
                <div id="planAceleradoResultadoWrap"></div>
            </div>
            <div class="modal-footer">
                <button class="btn-modal btn-cancel" onclick="this.closest('.modal-overlay').remove()">Cerrar</button>
            </div>
        </div>`;

    document.body.appendChild(modal);
    renderConservarSection();
}

function renderConservarSection() {
    const wrap = document.getElementById('planConservarSection');
    if (!wrap) return;
    const candidatos = obtenerCursosConservablesPendientes();
    if (candidatos.length === 0) { wrap.innerHTML = ''; return; }

    const filas = candidatos.map(c => {
        const label = Number.isInteger(parseFloat(c.userSem)) ? `S${c.userSem}` : `Verano ${Math.floor(c.userSem)}`;
        return `<label style="display:flex; align-items:center; gap:8px; padding:6px 10px; background:#141a23; border:1px solid #2c3848; border-radius:6px; font-size:0.85rem;">
            <input type="checkbox" class="plan-conservar-check" value="${c.id}">
            <span style="color:var(--accent); font-weight:700;">${c.id}</span>
            <span style="color:#e5e7eb; flex:1;">${c.name}</span>
            <span style="color:var(--text-dim);">${label}</span>
        </label>`;
    }).join('');

    wrap.innerHTML = `
        <div class="input-group">
            <label class="input-label" style="font-size:0.8rem;">Cursos pendientes que ya planeaste — por defecto se replanifican. Marcá los que querés conservar tal cual (ej. un verano ya armado a mano).</label>
            <div style="display:flex; gap:8px; margin-bottom:8px;">
                <button type="button" class="hor-btn-ghost" onclick="marcarTodosConservar(true)">Conservar todos</button>
                <button type="button" class="hor-btn-ghost" onclick="marcarTodosConservar(false)">Replanificar todos</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px; max-height:180px; overflow-y:auto;">${filas}</div>
        </div>`;
}

function marcarTodosConservar(valor) {
    document.querySelectorAll('.plan-conservar-check').forEach(cb => cb.checked = valor);
}

async function generarPlanAceleradoUI() {
    if (!courseHistoryData) await loadCourseHistory();

    const minInput = document.getElementById('planMinCred');
    const maxInput = document.getElementById('planMaxCred');
    const min = parseFloat(minInput.value) || 18;
    const max = maxInput.value.trim() === '' ? null : parseFloat(maxInput.value);

    if (max !== null && max < min) { alert('❌ El máximo no puede ser menor que el mínimo.'); return; }

    localStorage.setItem('TecPlanner_PlanMinCred', min);
    localStorage.setItem('TecPlanner_PlanMaxCred', max === null ? '' : max);

    const idsConservar = [...document.querySelectorAll('.plan-conservar-check:checked')].map(cb => cb.value);
    const tfgAlFinal    = document.getElementById('planSoloTFGFinal')?.checked || false;

    planAceleradoResultado = calcularPlanAcelerado(min, max, idsConservar, tfgAlFinal);
    renderPlanAceleradoResultado();
}

function renderPlanAceleradoResultado() {
    const wrap = document.getElementById('planAceleradoResultadoWrap');
    if (!wrap || !planAceleradoResultado) return;

    const { plan, advertencias } = planAceleradoResultado;

    if (plan.length === 0) {
        wrap.innerHTML = `
            <div style="background:#141a23; border:1px solid #2c3848; border-radius:8px; padding:24px; text-align:center; color:var(--text-dim); margin-top:14px;">
                ✅ No hay cursos pendientes por planificar — ¡ya tenés todo asignado o aprobado!
            </div>`;
        return;
    }

    const semFinal    = plan[plan.length - 1].semestre;
    const semFinalEnt = Math.ceil(semFinal);
    const anios       = (semFinalEnt / 2).toFixed(1);

    let html = `
        <div style="background:#141a23; border:1px solid #2c3848; border-left:4px solid #10b981; border-radius:8px; padding:18px; text-align:center; margin-top:14px;">
            <div style="color:var(--text-dim); font-size:0.8rem; text-transform:uppercase; letter-spacing:1px; margin-bottom:6px;">Con este plan terminarías en</div>
            <div style="font-size:2.4rem; font-weight:700; color:#5ff1c0; line-height:1;">${semFinalEnt} <span style="font-size:1.1rem; color:var(--text-dim);">semestres</span></div>
            <div style="color:var(--text-dim); font-size:0.85rem; margin-top:4px;">~${anios} años · ${plan.length} período${plan.length !== 1 ? 's' : ''}</div>
        </div>`;

    plan.forEach(bloque => {
        const label = bloque.esVerano ? `Verano ${Math.floor(bloque.semestre)}` : `Semestre ${bloque.semestre}`;
        const tag = bloque.anclado
            ? `<span style="background:#3b82f6; color:#fff; font-size:0.65rem; padding:1px 8px; border-radius:8px; font-weight:700; margin-left:8px;">FIJO</span>`
            : '';
        html += `
            <div style="background:#141a23; border:1px solid #2c3848; border-radius:8px; margin-top:10px; overflow:hidden;">
                <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 16px;
                            background:${bloque.esVerano ? 'rgba(255,107,53,0.08)' : 'rgba(126,166,217,0.06)'};
                            border-left:3px solid ${bloque.esVerano ? '#ff6b35' : 'var(--accent)'};">
                    <span style="font-weight:700; color:#e5e7eb;">${label}${tag}</span>
                    <span style="font-size:0.8rem; color:${bloque.bajoMinimo ? '#f59e0b' : 'var(--text-dim)'};">
                        ${bloque.creditos} créditos ${bloque.bajoMinimo ? '⚠️ por debajo del mínimo (sin más cursos disponibles a tiempo)' : ''}
                    </span>
                </div>
                ${bloque.cursos.map(c => `
                    <div style="display:flex; justify-content:space-between; padding:7px 16px; border-top:1px solid #2c3848; font-size:0.85rem;">
                        <span><span style="color:var(--accent); font-weight:700; margin-right:6px;">${c.id}</span>${c.name}</span>
                        <span style="color:var(--text-dim);">${c.cred} cr</span>
                    </div>`).join('')}
            </div>`;
    });

    if (advertencias.length > 0) {
        html += `
            <div style="background:rgba(239,68,68,0.08); border:1px solid #ef4444; border-radius:8px; padding:14px; margin-top:14px; color:#f25d5d; font-size:0.85rem; line-height:1.5;">
                ${advertencias.map(a => `⚠️ ${a}`).join('<br><br>')}
            </div>`;
    }

    html += `<button class="btn-modal btn-confirm" style="width:100%; margin-top:16px; background:#10b981;" onclick="aplicarPlanAcelerado()">✅ Aplicar este plan a mis cursos pendientes</button>`;

    wrap.innerHTML = html;
}

function aplicarPlanAcelerado() {
    if (!planAceleradoResultado || !planAceleradoResultado.asignado.size) return;
    if (!confirm('Esto va a asignar/sobrescribir el semestre de todos tus cursos PENDIENTES que el plan movió (lo aprobado/cursando/fijo no se toca). ¿Continuar?')) return;

    planAceleradoResultado.asignado.forEach((semestre, id) => {
        const c = coursesDB.find(x => x.id === id);
        if (c) c.userSem = semestre;
    });

    saveToLocal();
    renderGrid();
    renderButtons();
    drawConnections();
    updateStats(activeFilterSemester);
    if (activeFilterSemester !== null) filterByUserSemester(activeFilterSemester);
    if (document.getElementById('characterSheet').classList.contains('open')) updateCharacterSheet();

    document.getElementById('planAceleradoModal')?.remove();
    alert('✅ Plan aplicado. Revisá tu árbol y ajustá lo que necesites a mano.');
}

// ---- Anclas (fijo) + pool planificable ----
function calcularAnchorsYPool(idsConservarSet, tfgAlFinal) {
    const anclas       = new Map(); // id -> slot
    const origenAncla  = new Map(); // id -> 'aprobado'|'cursando'|'electiva'|'conservado'

    coursesDB.forEach(c => {
        const st = c.status || 'pendiente';
        if ((st === 'aprobado' || st === 'cursando') && hasSem(c.userSem)) {
            anclas.set(c.id, parseFloat(c.userSem));
            origenAncla.set(c.id, st);
        }
    });

    let maxAncla = 0;
    anclas.forEach(v => { if (v > maxAncla) maxAncla = v; });
    const semestreInicio = maxAncla === 0 ? 1 : planNextSlot(maxAncla);

    coursesDB.forEach(c => {
        const st = c.status || 'pendiente';
        if (st !== 'pendiente' || anclas.has(c.id)) return;
        if (PLAN_ANCLAR_ORIGINAL_REGEX.test(c.name)) {
            let slot = hasSem(c.userSem) ? parseFloat(c.userSem) : semestreInicio;
            if (slot < semestreInicio) slot = semestreInicio;
            anclas.set(c.id, slot);
            origenAncla.set(c.id, 'electiva');
        }
    });

    idsConservarSet.forEach(id => {
        if (anclas.has(id)) return;
        const c = coursesDB.find(x => x.id === id);
        if (c && hasSem(c.userSem)) {
            let slot = parseFloat(c.userSem);
            if (slot < semestreInicio) slot = semestreInicio;
            anclas.set(id, slot);
            origenAncla.set(id, 'conservado');
        }
    });

    function esPendienteReal(c) {
        const st = c.status || 'pendiente';
        if (st === 'aprobado' || st === 'cursando') return false;
        if (anclas.has(c.id)) return false;
        if (st === 'reprobado' && coursesDB.some(x => x.originalId === c.id)) return false;
        return true;
    }

    const poolCompleto = coursesDB.filter(esPendienteReal);
    const tfgIds  = new Set(coursesDB.filter(c => PLAN_TFG_REGEX.test(c.name)).map(c => c.id));
    const pool    = tfgAlFinal ? poolCompleto.filter(c => !tfgIds.has(c.id)) : poolCompleto;
    const poolTFG = tfgAlFinal ? poolCompleto.filter(c => tfgIds.has(c.id))  : [];

    return { anclas, origenAncla, semestreInicio, pool, poolTFG };
}

function construirBloquesAnclados(anclas, origenAncla) {
    const porSlot = new Map();
    anclas.forEach((slot, id) => {
        const origen = origenAncla.get(id);
        if (origen !== 'electiva' && origen !== 'conservado') return;
        const c = coursesDB.find(x => x.id === id);
        if (!c) return;
        if (!porSlot.has(slot)) porSlot.set(slot, []);
        porSlot.get(slot).push(c);
    });
    return [...porSlot.entries()].map(([slot, cursos]) => ({
        semestre: slot, esVerano: !Number.isInteger(slot), cursos,
        creditos: cursos.reduce((s, c) => s + c.cred, 0), anclado: true
    }));
}

// ---- Bloques (correquisitos fusionados) + grafo de dependencias ----
function construirBundles(lista) {
    const idSet  = new Set(lista.map(c => c.id));
    const parent = new Map(lista.map(c => [c.id, c.id]));
    const find   = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
    const union  = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };

    lista.forEach(c => c.coreqs.forEach(co => {
        const real = resolveCourseId(co);
        if (idSet.has(real)) union(c.id, real);
    }));

    const grupos = new Map();
    lista.forEach(c => {
        const raiz = find(c.id);
        if (!grupos.has(raiz)) grupos.set(raiz, []);
        grupos.get(raiz).push(c);
    });

    return [...grupos.values()].map(miembros => ({
        id: miembros.map(m => m.id).sort().join('+'),
        miembros,
        ids: new Set(miembros.map(m => m.id)),
        cred: miembros.reduce((s, m) => s + m.cred, 0),
        unlocks: miembros.reduce((s, m) => s + coursesDB.filter(x => x.reqs.includes(m.id)).length, 0),
        blockMin: Math.min(...miembros.map(m => m.block)),
        tiposApertura: tiposAperturaDeCursos(miembros),
        dependientes: []
    }));
}

function construirGrafoBundles(bundles) {
    const bundleDeCurso = new Map();
    bundles.forEach(b => b.miembros.forEach(m => bundleDeCurso.set(m.id, b)));

    bundles.forEach(b => {
        b.reqsExternos = new Set();
        b.miembros.forEach(m => m.reqs.forEach(r => {
            const real = resolveCourseId(r);
            if (b.ids.has(real)) return;
            b.reqsExternos.add(real);
        }));
    });

    bundles.forEach(b => {
        b.reqsExternos.forEach(real => {
            const bReq = bundleDeCurso.get(real);
            if (bReq) bReq.dependientes.push(b);
        });
    });

    return bundleDeCurso;
}

// ---- Pase hacia adelante: semestre más temprano posible por bloque ----
function calcularEPSTodos(bundles, bundleDeCurso, anclas, semestreInicio) {
    const eps = new Map();
    const bundlesPorId = new Map(bundles.map(b => [b.id, b]));
    const pendientesCalc = new Set(bundles.map(b => b.id));
    let progreso = true, guard = 0;

    while (pendientesCalc.size > 0 && progreso && guard < 500) {
        progreso = false; guard++;
        for (const bid of [...pendientesCalc]) {
            const b = bundlesPorId.get(bid);
            let listo = true, base = semestreInicio;
            for (const real of b.reqsExternos) {
                let slot;
                if (anclas.has(real)) {
                    slot = anclas.get(real);
                } else {
                    const owner = bundleDeCurso.get(real);
                    if (!owner) continue;
                    if (!eps.has(owner.id)) { listo = false; break; }
                    slot = eps.get(owner.id);
                }
                const candidato = planNextSlot(slot);
                if (candidato > base) base = candidato;
            }
            if (!listo) continue;
            const tipos = b.tiposApertura.size > 0 ? b.tiposApertura : new Set(['sem1', 'sem2']);
            eps.set(bid, planSiguienteSlotValido(base, tipos));
            pendientesCalc.delete(bid);
            progreso = true;
        }
    }
    return { eps, sinResolver: [...pendientesCalc].map(id => bundlesPorId.get(id)) };
}

// ---- Pase hacia atrás: semestre más tardío posible sin atrasar el piso ----
function calcularLPSTodos(bundles, semestreInicio, Ttarget) {
    const idsValidos = new Set(bundles.map(b => b.id));
    const lps = new Map();
    const bundlesPorId = new Map(bundles.map(b => [b.id, b]));
    const pendientesCalc = new Set(bundles.map(b => b.id));
    let progreso = true, guard = 0;

    while (pendientesCalc.size > 0 && progreso && guard < 500) {
        progreso = false; guard++;
        for (const bid of [...pendientesCalc]) {
            const b = bundlesPorId.get(bid);
            const depsValidos = b.dependientes.filter(d => idsValidos.has(d.id));
            let listo = true, tope = Ttarget;
            for (const dep of depsValidos) {
                if (lps.has(dep.id)) {
                    const candidato = planPrevSlot(lps.get(dep.id));
                    if (candidato < tope) tope = candidato;
                } else { listo = false; break; }
            }
            if (!listo) continue;
            const tipos = b.tiposApertura.size > 0 ? b.tiposApertura : new Set(['sem1', 'sem2']);
            lps.set(bid, planAnteriorSlotValido(tope, tipos, semestreInicio));
            pendientesCalc.delete(bid);
            progreso = true;
        }
    }
    return lps;
}

// ---- Reparto real: obligatorios primero (topados por el tope DURO), relleno
// opcional topado por el tope BALANCEADO ----
function programarConSlack(bundles, eps, lps, anclas, semestreInicio, capDuroRegular, capBalanceRegular, capVerano) {
    const asignado = new Map();
    const plan = [];
    const bundlesPorId = new Map(bundles.map(b => [b.id, b]));
    let restantes = new Set(bundles.map(b => b.id));
    const advertenciasSlack = [];
    const advertidos = new Set(); // evita spamear la misma advertencia en cada slot que se reintenta

    function reqsListos(b, slot) {
        for (const real of b.reqsExternos) {
            const s = anclas.has(real) ? anclas.get(real) : asignado.get(real);
            if (s === undefined || !(s < slot)) {
                if (!anclas.has(real) && !bundlesPorId.has(real) && !coursesDB.some(x => x.id === real)) continue;
                if (s === undefined) return false;
                if (!(s < slot)) return false;
            }
        }
        return true;
    }

    let slot = semestreInicio, guard = 0;
    while (restantes.size > 0 && guard < 300) {
        guard++;
        const tipo = planTipoSlot(slot);
        const candidatos = [...restantes]
            .map(id => bundlesPorId.get(id))
            .filter(b => b.tiposApertura.has(tipo) && (eps.get(b.id) ?? Infinity) <= slot && reqsListos(b, slot));

        candidatos.sort((a, b) => {
            const slackA = (lps.get(a.id) ?? Infinity) - (eps.get(a.id) ?? slot);
            const slackB = (lps.get(b.id) ?? Infinity) - (eps.get(b.id) ?? slot);
            if (slackA !== slackB) return slackA - slackB;
            if (b.unlocks !== a.unlocks) return b.unlocks - a.unlocks;
            return a.blockMin - b.blockMin;
        });

        const obligatorios = candidatos.filter(b => slot >= (lps.get(b.id) ?? slot));
        const opcionales    = candidatos.filter(b => !obligatorios.includes(b));

        // Tope duro: siempre manda (8cr fijo en verano, o tu máximo en semestre regular).
        // Los obligatorios SOLO respetan este tope — nunca el balanceado — porque
        // frenarlos por balance podría atrasar la graduación real.
        const capDuro = (tipo === 'verano') ? capVerano : capDuroRegular;
        // Tope balanceado: solo limita a los opcionales, para no empacar de más
        // cuando repartir parejo alcanza igual para graduarse en la misma cantidad
        // de semestres.
        const capBalance = (tipo === 'verano') ? capVerano : Math.min(capBalanceRegular, capDuroRegular);

        const seleccionados = [];
        let creditos = 0;

        obligatorios.forEach(b => {
            const cabe = capDuro === Infinity || seleccionados.length === 0 || (creditos + b.cred) <= capDuro;
            if (!cabe) {
                if (!advertidos.has(b.id)) {
                    advertidos.add(b.id);
                    advertenciasSlack.push(
                        `${b.miembros.map(m => m.id).join('+')} es un cuello de botella pero no cupo en el tope de ` +
                        `${tipo === 'verano' ? 'créditos de verano' : 'créditos del semestre'} ${slot}; se pospuso, ` +
                        `lo que puede atrasar la graduación respecto a la estimación teórica.`
                    );
                }
                return;
            }
            seleccionados.push(b); creditos += b.cred;
        });

        opcionales.forEach(b => {
            const cabe = capBalance === Infinity || seleccionados.length === 0 || (creditos + b.cred) <= capBalance;
            if (!cabe) return;
            seleccionados.push(b); creditos += b.cred;
        });

        if (seleccionados.length > 0) {
            seleccionados.forEach(b => { b.miembros.forEach(m => asignado.set(m.id, slot)); restantes.delete(b.id); });
            plan.push({ semestre: slot, esVerano: tipo === 'verano', cursos: seleccionados.flatMap(b => b.miembros), creditos });
        }

        slot = planNextSlot(slot);
    }

    return { asignado, plan, sinUbicar: [...restantes].map(id => bundlesPorId.get(id)), advertenciasSlack };
}

// ---- Reconstruye el plan (por curso y por semestre) desde un mapa bundle->slot ----
function reconstruirPlanDesdeBundles(bundles, slotDeBundle) {
    const asignado = new Map();
    const porSlot = new Map();
    bundles.forEach(b => {
        const slot = slotDeBundle.get(b.id);
        b.miembros.forEach(m => asignado.set(m.id, slot));
        if (!porSlot.has(slot)) porSlot.set(slot, { semestre: slot, esVerano: !Number.isInteger(slot), cursos: [], creditos: 0 });
        const acc = porSlot.get(slot);
        acc.cursos.push(...b.miembros);
        acc.creditos += b.cred;
    });
    return { asignado, plan: [...porSlot.values()] };
}

// ---- Explica por qué un semestre con pocos créditos no se pudo llenar más:
// busca, para cada curso de ese bloque, si alguno de sus requisitos se resolvió
// justo en el semestre inmediatamente anterior — eso lo convierte en el
// "cuello de botella" real que impide adelantarlo más.
function explicarBloqueBajoMinimo(bloque, asignado, anclas) {
    const razones = [];
    bloque.cursos.forEach(c => {
        (c.reqs || []).forEach(r => {
            const real = resolveCourseId(r);
            const s = anclas.has(real) ? anclas.get(real) : asignado.get(real);
            if (s === undefined) return;
            if (planNextSlot(s) === bloque.semestre) {
                razones.push(`${c.id} depende de ${real} (asignado en S${s})`);
            }
        });
    });
    return [...new Set(razones)];
}

// ---- Compactación hacia atrás: intenta adelantar cada bloque al slot más
// temprano posible que aún cumpla requisitos, ventana de apertura y el tope
// duro de créditos. Corre varias pasadas porque adelantar un curso puede
// liberar espacio o completar un requisito que permite adelantar a otro.
// Esto NO puede bajar del piso teórico (Ttarget) — si un semestre sigue
// quedando flaco después de esto, es una cadena real de requisitos, no un
// error de reparto.
function compactarBundlesHaciaAtras(bundles, slotDeBundle, anclas, semestreInicio, capRegular, capVerano) {
    const bundlesPorId = new Map(bundles.map(b => [b.id, b]));
    const ownerDeReal  = new Map();
    bundles.forEach(b => b.ids.forEach(id => ownerDeReal.set(id, b)));

    function creditosEnSlot(slot, excluirId) {
        let total = 0;
        slotDeBundle.forEach((s, id) => {
            if (id === excluirId || s !== slot) return;
            total += bundlesPorId.get(id).cred;
        });
        return total;
    }

    function reqsCumplenEn(b, slotCandidato) {
        for (const real of b.reqsExternos) {
            let s;
            if (anclas.has(real)) {
                s = anclas.get(real);
            } else {
                const owner = ownerDeReal.get(real);
                if (!owner) continue; // no pertenece al pool planificable, no bloquea
                s = slotDeBundle.get(owner.id);
            }
            if (s === undefined || !(s < slotCandidato)) return false;
        }
        return true;
    }

    let movidoAlguno = true, vueltas = 0;
    while (movidoAlguno && vueltas < 8) {
        movidoAlguno = false; vueltas++;
        // De más tardío a más temprano: así liberar un slot atrás abre paso
        // a los siguientes candidatos en la misma pasada.
        const ordenTardio = [...bundles].sort((a, b) => slotDeBundle.get(b.id) - slotDeBundle.get(a.id));

        for (const b of ordenTardio) {
            const slotActual = slotDeBundle.get(b.id);
            let candidato = semestreInicio, mejor = null;

            while (candidato < slotActual) {
                const tipo = planTipoSlot(candidato);
                if (b.tiposApertura.has(tipo) && reqsCumplenEn(b, candidato)) {
                    const cap = tipo === 'verano' ? capVerano : capRegular;
                    const usados = creditosEnSlot(candidato, b.id);
                    if (cap === Infinity || usados === 0 || (usados + b.cred) <= cap) {
                        mejor = candidato;
                        break; // el primer slot temprano que sirve
                    }
                }
                candidato = planNextSlot(candidato);
            }

            if (mejor !== null) {
                slotDeBundle.set(b.id, mejor);
                movidoAlguno = true;
            }
        }
    }
    return slotDeBundle;
}

// ---- Motor completo ----
function calcularPlanAcelerado(minCred, maxCred, idsConservar, tfgAlFinal) {
    const idsConservarSet = new Set(idsConservar);
    const { anclas, origenAncla, semestreInicio, pool, poolTFG } = calcularAnchorsYPool(idsConservarSet, tfgAlFinal);
    const advertencias = [];

    if (pool.length === 0 && poolTFG.length === 0) {
        const bloquesAnclados = fusionarBloquesPorSemestre(construirBloquesAnclados(anclas, origenAncla))
            .sort((a, b) => a.semestre - b.semestre);
        return { plan: bloquesAnclados, advertencias, asignado: new Map() };
    }

    const bundles = construirBundles(pool);
    const bundleDeCurso = construirGrafoBundles(bundles);

    bundles.forEach(b => {
        if (b.tiposApertura.size === 0 && b.miembros.length > 1) {
            advertencias.push(`Conflicto de correquisito: ${b.miembros.map(m => m.id).join(', ')} no comparten ninguna ventana de apertura en común. Se planificarán igual asumiendo semestres regulares — revisalo a mano.`);
            b.tiposApertura = new Set(['sem1', 'sem2']);
        }
    });

    const { eps, sinResolver } = calcularEPSTodos(bundles, bundleDeCurso, anclas, semestreInicio);
    if (sinResolver.length > 0) {
        advertencias.push(`No se pudo calcular una fecha para: ${sinResolver.flatMap(b => b.miembros.map(m => m.id)).join(', ')} (posible ciclo de requisitos o dato faltante). Quedaron fuera del plan.`);
    }
    const bundlesResolubles = bundles.filter(b => eps.has(b.id));

    let Ttarget = semestreInicio;
    eps.forEach(v => { if (v > Ttarget) Ttarget = v; });

    const lps = calcularLPSTodos(bundlesResolubles, semestreInicio, Ttarget);

    // Reparto balanceado: en vez de empacar cada semestre regular al máximo,
    // se calcula un tope parejo = créditos restantes que NO caben en veranos
    // (asumiendo que los veranos siempre se llenan a su tope de 8) repartidos
    // entre los semestres regulares restantes hasta la meta teórica (Ttarget).
    const capDuroRegular     = maxCred || Infinity;
    const periodosVerano     = planContarSlots(semestreInicio, Ttarget, 'verano');
    const periodosRegulares  = planContarSlots(semestreInicio, Ttarget, 'regular');
    const totalCreditosPool  = bundlesResolubles.reduce((s, b) => s + b.cred, 0);
    const capacidadVeranoEstim  = Math.min(periodosVerano * 8, totalCreditosPool);
    const creditosParaRegulares = Math.max(totalCreditosPool - capacidadVeranoEstim, 0);
    const capBalanceRegular = periodosRegulares > 0
        ? Math.min(capDuroRegular, Math.max(1, Math.ceil(creditosParaRegulares / periodosRegulares)))
        : capDuroRegular;

    const { asignado: asignadoInicial, plan: planInicial, sinUbicar, advertenciasSlack } =
        programarConSlack(bundlesResolubles, eps, lps, anclas, semestreInicio, capDuroRegular, capBalanceRegular, 8);

    advertencias.push(...advertenciasSlack);

    if (sinUbicar.length > 0) {
        advertencias.push(`No se pudieron ubicar: ${sinUbicar.flatMap(b => b.miembros.map(m => m.id)).join(', ')}.`);
    }

    // Compactación: intenta adelantar cursos a semestres anteriores con
    // espacio libre. Solo opera sobre lo que sí se logró ubicar.
    const bundlesUbicados = bundlesResolubles.filter(b => asignadoInicial.has(b.miembros[0].id));
    const slotDeBundle = new Map(bundlesUbicados.map(b => [b.id, asignadoInicial.get(b.miembros[0].id)]));

    // La compactación usa el tope BALANCEADO, no el máximo duro — si usara el
    // máximo, apilaría todo contra tu límite en los primeros semestres y
    // rompería el reparto parejo que ya se calculó. Solo adelanta un curso si
    // cabe dentro de una carga pareja; si no cabe en ningún lado, se queda
    // donde estaba (eso confirma un piso real de requisitos, no falta de cupo).
    compactarBundlesHaciaAtras(bundlesUbicados, slotDeBundle, anclas, semestreInicio, capBalanceRegular, 8);
    const { asignado, plan: planNuevo } = reconstruirPlanDesdeBundles(bundlesUbicados, slotDeBundle);

    if (tfgAlFinal && poolTFG.length > 0) {
        let ultimoUsado = semestreInicio - 1;
        anclas.forEach(v => { if (v > ultimoUsado) ultimoUsado = v; });
        asignado.forEach(v => { if (v > ultimoUsado) ultimoUsado = v; });

        const tiposTFG = tiposAperturaDeCursos(poolTFG);
        const tiposFinal = tiposTFG.size > 0 ? tiposTFG : new Set(['sem1', 'sem2']);
        const semestreTFG = planSiguienteSlotValido(planNextSlot(ultimoUsado), tiposFinal);

        const reqsFaltantes = new Set();
        poolTFG.forEach(c => c.reqs.forEach(r => {
            const real = resolveCourseId(r);
            const s = anclas.get(real) ?? asignado.get(real);
            if (s === undefined || !(s < semestreTFG)) {
                if (coursesDB.some(x => x.id === real)) reqsFaltantes.add(r);
            }
        }));
        if (reqsFaltantes.size) {
            advertencias.push(`El Trabajo Final de Graduación necesita estos cursos y no quedaron listos a tiempo: ${[...reqsFaltantes].join(', ')}.`);
        }

        poolTFG.forEach(c => asignado.set(c.id, semestreTFG));
        planNuevo.push({
            semestre: semestreTFG, esVerano: !Number.isInteger(semestreTFG),
            cursos: poolTFG, creditos: poolTFG.reduce((s, c) => s + c.cred, 0), anclado: false
        });
    }

    const bloquesAnclados = construirBloquesAnclados(anclas, origenAncla);
    const plan = fusionarBloquesPorSemestre([...bloquesAnclados, ...planNuevo])
        .sort((a, b) => a.semestre - b.semestre)
        .map(b => ({ ...b, bajoMinimo: !b.esVerano && !b.anclado && b.creditos < minCred }));

    plan.forEach(b => {
        if (b.bajoMinimo) {
            const razones = explicarBloqueBajoMinimo(b, asignado, anclas);
            advertencias.push(
                razones.length > 0
                    ? `Semestre ${b.semestre} quedó con pocos créditos (${b.creditos}) porque estos cursos no pueden ir antes: ${razones.join('; ')}.`
                    : `Semestre ${b.semestre} quedó con pocos créditos (${b.creditos}) — no se encontró una dependencia específica que lo explique, probablemente ya no quedan más cursos disponibles para adelantar ahí.`
            );
        }
    });
    
    return { plan, advertencias, asignado };
}


// =============================================================================
// 15. MODALES DE INFO (tutorial, acerca de)
// =============================================================================

// Salta a una sección dentro de un manual (usa el scroll del modal que lo contiene)
function manIr(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Abre el tutorial / manual de usuario
function openTutorial() {
    document.getElementById('tutorialModal').style.display = 'flex';
}

// Cierra el tutorial y lo marca como visto
function closeTutorial() {
    document.getElementById('tutorialModal').style.display = 'none';
    localStorage.setItem('TecPlanner_TutorialSeen', 'true');
}

// Abre el modal "Acerca de"
function openAboutModal() {
    document.getElementById('infoModal').classList.add('active');
    document.body.style.overflow = 'hidden';
}

// Cierra el modal "Acerca de"
function closeAboutModal() {
    document.getElementById('infoModal').classList.remove('active');
    document.body.style.overflow = '';
}

// Cierra el modal "Acerca de" con la tecla Escape
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAboutModal();
});

// Muestra el modal "Acerca de" en la primera visita (ya no llamado automáticamente)
function checkFirstVisit() {
    if (!localStorage.getItem('TecPlanner_VisitedBefore')) {
        setTimeout(() => openAboutModal(), 2000);
        localStorage.setItem('TecPlanner_VisitedBefore', 'true');
    }
}


// =============================================================================
// 16. ANALÍTICA (notificaciones Discord)
// =============================================================================

// Registra una apertura de la app y notifica por Discord.
// Nota: los contadores numéricos vía JSONBin se quitaron (se desincronizaban y
// dejaron de ser confiables). Ahora solo se reporta si el usuario es nuevo o
// recurrente, junto con la carrera activa.
async function notifyOpen() {
    const WEBHOOK     = 'https://discord.com/api/webhooks/1496671101294481418/zFhuYS-F88Zu9Aahv_FXNEOOHd3IqEb3cXyW7DFerpOEZawcFZNunFqAcM85TA83lIWA';
    const COOLDOWN_MS = 30 * 60 * 1000;

    const ahora     = Date.now();
    const ultimaVez = parseInt(localStorage.getItem('TecPlanner_LastNotify') || '0');
    if (ahora - ultimaVez < COOLDOWN_MS) return;
    localStorage.setItem('TecPlanner_LastNotify', ahora.toString());

    const esNuevo = !localStorage.getItem('TecPlanner_EverOpened');
    if (esNuevo) localStorage.setItem('TecPlanner_EverOpened', 'true');

    const major        = localStorage.getItem('TecPlanner_ActiveMajor') || 'sin_carrera';
    const now           = new Date().toLocaleString('es-CR', { timeZone: 'America/Costa_Rica' });
    const tipoUsuario   = esNuevo ? '🆕 **Usuario nuevo**' : 'Usuario recurrente';
    const carreraLabel  = `${careers_information[major]?.icon || ''} ${careers_information[major]?.name || major}`;

    // --- Umami: evento agregado para el dashboard ---
    if (typeof umami !== 'undefined') {
        umami.track('apertura_app', {
            carrera: major,
            tipo: esNuevo ? 'nuevo' : 'recurrente'
        });
    }

    fetch(WEBHOOK, {


        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            embeds: [{
                title: 'TecPlanner fue abierto',
                color: esNuevo ? 0x10b981 : 0x8257e6,
                fields: [
                    {
                        name:   'Detalle',
                        value:  [`${now}`, `Carrera: ${carreraLabel}`, tipoUsuario].join('\n'),
                        inline: false
                    }
                ]
            }]
        })
    }).catch(() => {});
}


// =============================================================================
// 18b. HISTORIAL DE APERTURA DE CURSOS (frecuencia por semestre / verano)
// =============================================================================

let courseHistoryData = null;
let courseHistoryPromise = null;

// Carga (una sola vez) el output/history.json generado por el scraper
function loadCourseHistory() {
    if (courseHistoryPromise) return courseHistoryPromise;
    courseHistoryPromise = fetch('scraper/output/history.json')
        .then(res => res.ok ? res.json() : {})
        .then(data => { courseHistoryData = data; return data; })
        .catch(() => { courseHistoryData = {}; return {}; });
    return courseHistoryPromise;
}

// Analiza el arreglo historial (ej: ["2025-1","2025-1V","2026-2"]) y resume
// en qué semestres suele abrirse el curso y si tuvo oferta de verano.
function analizarAperturaCurso(courseId) {
    const entry = courseHistoryData && courseHistoryData[courseId];
    if (!entry || !Array.isArray(entry.historial) || entry.historial.length === 0) return null;

    let sem1 = false, sem2 = false, verano = false;
    entry.historial.forEach(etiqueta => {
        const periodo = etiqueta.split('-')[1]; // "1", "2", "1V", "2V"...
        if (!periodo) return;
        if (periodo.endsWith('V')) verano = true;
        else if (periodo === '1') sem1 = true;
        else if (periodo === '2') sem2 = true;
    });

    let semestreMsg = null;
    if (sem1 && sem2) semestreMsg = 'Este curso normalmente abre <strong>todos</strong> los semestres.';
    else if (sem1)     semestreMsg = 'Este curso normalmente abre el <strong>primer semestre</strong> del año.';
    else if (sem2)     semestreMsg = 'Este curso normalmente abre el <strong>segundo semestre</strong> del año.';

    if (!semestreMsg && !verano) return null;
    return { semestreMsg, verano };
}

// Igual que analizarAperturaCurso, pero en formato de flags booleanos para el
// planificador acelerado. Si no hay datos históricos, se asume que puede abrir
// en cualquier semestre regular (pero NUNCA se asume verano sin evidencia).
function obtenerAperturaFlags(courseId) {
    const entry = courseHistoryData && courseHistoryData[courseId];
    if (!entry || !Array.isArray(entry.historial) || entry.historial.length === 0) {
        return { sem1: true, sem2: true, verano: false, sinDatos: true };
    }
    let sem1 = false, sem2 = false, verano = false;
    entry.historial.forEach(etiqueta => {
        const periodo = etiqueta.split('-')[1];
        if (!periodo) return;
        if (periodo.endsWith('V')) verano = true;
        else if (periodo === '1') sem1 = true;
        else if (periodo === '2') sem2 = true;
    });
    if (!sem1 && !sem2) { sem1 = true; sem2 = true; } // seguridad: nunca dejar un curso sin ventana regular
    return { sem1, sem2, verano, sinDatos: false };
}

// Pinta el aviso minimalista arriba del modal de curso
function renderAperturaInfo(courseId) {
    const cont = document.getElementById('modalAperturaInfo');
    if (!cont) return;

    if (!courseHistoryData) {
        cont.style.display = 'none';
        loadCourseHistory().then(() => renderAperturaInfo(courseId));
        return;
    }

    const info = analizarAperturaCurso(courseId);
    if (!info) { cont.style.display = 'none'; cont.innerHTML = ''; return; }

    cont.style.display = 'flex';
    cont.innerHTML = `
        ${info.semestreMsg ? `<div class="apertura-line">${info.semestreMsg}</div>` : ''}
        ${info.verano ? `<div class="apertura-line apertura-verano">Este curso se impartió en <strong>verano</strong>.</div>` : ''}
    `;
}

// =============================================================================
// 19. TOUR GUIADO INTERACTIVO (con acciones reales en cada paso)
// =============================================================================

let tourDynamicModal   = null; // referencia al modal dinámico abierto por el tour (simulador, horario)
let tourHoverCourseId  = null; // curso resaltado con hover durante el tour

function tourOpenProfileSheet() {
    const s = document.getElementById('characterSheet');
    if (s && !s.classList.contains('open')) toggleCharacterSheet();
}
function tourCloseProfileSheet() {
    const s = document.getElementById('characterSheet');
    if (s && s.classList.contains('open')) toggleCharacterSheet();
}

function tourFirstNode()   { return document.querySelector('.node'); }
function tourFirstPeriod() {
    const periods = [...new Set(coursesDB.map(c => parseFloat(c.userSem)).filter(n => !isNaN(n) && n >= 0))].sort((a, b) => a - b);
    return periods.length ? periods[0] : null;
}

function tourModalAbierto() { return document.getElementById('courseModal').style.display === 'flex'; }
function tourAbrirModalDemo() {
    if (tourModalAbierto()) return;
    const n = tourFirstNode();
    const c = n && coursesDB.find(x => x.id === n.id);
    if (c) openModal(c);
}

const TOUR_STEPS = [
    {
        target: null,
        title: '¡Bienvenido a TecPlanner!',
        text: 'Te voy a mostrar cada botón y, después, qué hace al usarlo. Usá las flechas <strong>← →</strong> del teclado para avanzar, y salí cuando quieras con "Saltar" o Esc.<br><br>¿Preferís el manual en texto? <a href="#" onclick="event.preventDefault(); endTour(); openTutorial();" style="color:var(--filter-selected); font-weight:700;">Verlo acá</a>',
        placement: 'center'
    },

    // --- BUSCAR ---
    { target: () => document.getElementById('searchBox'), title: 'Buscar cursos', text: 'Este es el buscador. Escribí un código o nombre y filtra en vivo.', placement: 'bottom' },
    {
        target: () => document.getElementById('searchBox'),
        title: 'Así funciona',
        text: 'Escribí <strong>"física"</strong> y mirá cómo se resaltan los cursos que coinciden.',
        placement: 'bottom',
        onEnter: () => { const b = document.getElementById('searchBox'); if (b) { b.value = 'física'; searchCourse('física'); b.focus(); } },
        onExit:  () => { const b = document.getElementById('searchBox'); if (b) { b.value = ''; searchCourse(''); } }
    },

    // --- ABRIR CURSO ---
    {
        target: () => tourFirstNode(),
        title: 'Tu malla curricular',
        text: 'Cada tarjeta es un curso. Hacé clic en cualquiera para ver esto:',
        placement: 'right',
        onEnter: () => tourFirstNode()?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
    },
    {
        target: () => tourFirstNode(),
        title: 'Leé los colores',
        text: 'El borde de la tarjeta indica el estado: <strong style="color:#a8b0bd">gris</strong> pendiente, <strong style="color:#22d3ee">cian</strong> cursando, <strong style="color:#6ce497">verde</strong> aprobado.<br>' +
              'Un punto <strong style="color:#f59e0b">naranja</strong> = lo llevás adelantado, <strong style="color:#f15e5e">rojo</strong> = atrasado. ⚠️ = faltan requisitos. 🔑 = curso clave (desbloquea 3 o más).',
        placement: 'right',
        onEnter: () => tourFirstNode()?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
    },
    {
        target: () => tourModalAbierto() ? document.querySelector('#courseModal .modal-content') : null,
        title: 'Así se ve',
        text: 'Cada curso tiene su ventana. <em>No hace falta que guardes nada, es solo demostración.</em>',
        placement: 'right',
        onEnter: () => tourAbrirModalDemo()
    },
    {
        target: () => tourModalAbierto() ? document.getElementById('statusContainer') : null,
        title: 'Estado del curso',
        text: 'Pendiente, Cursando, Aprobado o Reprobado. Si marcás <strong>Reprobado</strong>, te ofrece crear un <strong>nuevo intento</strong> como tarjeta aparte, sin perder el historial.',
        placement: 'right',
        onEnter: () => tourAbrirModalDemo()
    },
    {
        target: () => tourModalAbierto() ? document.getElementById('inpUserSem') : null,
        title: 'Semestre y nota',
        text: 'El semestre en que lo planeás o lo llevaste. Usá <strong>.5 para veranos</strong>: <strong>1.5</strong> es el verano entre S1 y S2. La nota mínima para aprobar es <strong>70</strong>.',
        placement: 'right',
        onEnter: () => tourAbrirModalDemo()
    },
    {
        target: () => { const el = document.getElementById('modalAperturaInfo'); return tourModalAbierto() && el && el.textContent.trim() ? el : null; },
        title: '¿Cuándo se abre?',
        text: 'Cuando hay historial, te dice en qué semestre suele abrirse el curso y si alguna vez se dio en <strong>verano</strong>. Sirve para no planificar algo que casi nunca se abre.',
        placement: 'right',
        onEnter: () => tourAbrirModalDemo(),
        onExit:  () => closeModal()
    },

    // --- RELACIONES (hover) ---
    { target: () => tourFirstNode(), title: 'Relaciones entre cursos', text: 'Pasá el mouse (sin clic) sobre un curso para ver sus conexiones.', placement: 'right' },
    {
        target: () => document.querySelector('.node.highlight-main') || tourFirstNode(),
        title: 'Así se ve',
        text: '<strong style="color:#ff0066">Rojo</strong> = requisitos, <strong style="color:#ffdd00">amarillo</strong> = correquisitos, <strong style="color:#00ff88">verde</strong> = lo que desbloquea.',
        placement: 'right',
        onEnter: () => { const n = tourFirstNode(); if (n) { tourHoverCourseId = n.id; handleHover(n.id, true); } },
        onExit:  () => { if (tourHoverCourseId) { handleHover(tourHoverCourseId, false); tourHoverCourseId = null; } }
    },

    // --- FILTRO SEMESTRE ---
    { target: () => document.getElementById('userSemestersBtn'), title: 'Filtrar por semestre', text: 'Estos botones aparecen según los semestres que planifiques. Fijate en el primero:', placement: 'bottom' },
    {
        target: () => { const p = tourFirstPeriod(); return p !== null ? document.getElementById(`btnS${p.toString().replace('.', '_')}`) : null; },
        title: 'Así filtra',
        text: 'Se resalta ese semestre, y en verde punteado lo que ya podrías llevar.',
        placement: 'bottom',
        onEnter: () => { const p = tourFirstPeriod(); if (p !== null) filterByUserSemester(p); },
        onExit:  () => filterByUserSemester(null)
    },

    // --- EDICIÓN RÁPIDA ---
    { target: () => document.querySelector('.quick-actions'), title: 'Edición rápida', text: 'Estos botones activan un modo de marcado rápido: <strong style="color:#aa5df2">CURSANDO</strong> y <strong style="color:#b8ec64">APROBADO</strong>. Ideal para cargar tu historial de golpe.', placement: 'bottom' },
    {
        target: () => document.querySelector('.quick-actions'),
        title: 'Así funciona',
        text: 'Con <strong style="color:#aa5df2">CURSANDO</strong> activado, un clic en cualquier curso lo marca (o desmarca) sin abrir el modal.',
        placement: 'bottom',
        onEnter: () => { if (editMode !== 'cursando') toggleEditMode('cursando'); },
        onExit:  () => { if (editMode === 'cursando') toggleEditMode('cursando'); }
    },

    // --- NOTAS MASIVAS ---
    { target: () => document.getElementById('btnNotas'), title: 'Carga masiva de notas', text: 'Este botón abre la carga de notas para todos tus cursos "Cursando" a la vez.', placement: 'bottom' },
    {
        target: () => document.getElementById('bulkGradesModal').style.display === 'flex' ? document.querySelector('#bulkGradesModal .modal-content') : null,
        title: 'Así se ve',
        text: 'Ingresás todas las notas de una sola vez, sin abrir cada curso.',
        placement: 'bottom',
        onEnter: () => openBulkGrades(),
        onExit:  () => closeBulkGrades()
    },

    // --- CRÉDITOS (sin acción, solo lectura) ---
    { target: () => document.getElementById('statsPanel'), title: 'Tus créditos', text: 'Comparás tus créditos contra el total oficial (de la carrera, o del semestre filtrado).', placement: 'bottom' },

    // --- SIMULADOR ---
    { target: () => document.getElementById('btnSimular'), title: 'Planificador acelerado', text: 'Este botón arma la ruta más rápida posible hacia tu graduación, respetando lo que ya cursaste.', placement: 'bottom' },
{
    target: () => tourDynamicModal ? tourDynamicModal.querySelector('.modal-content') : null,
    title: 'Así se ve',
    text: 'Elegís mínimo y máximo de créditos, generás el plan y lo revisás. <strong>Solo se aplica</strong> a tu malla si lo confirmás con el botón verde.',
    placement: 'right',
    onEnter: () => { openGraduationPlanner(); tourDynamicModal = document.body.lastElementChild; },
    onExit:  () => { tourDynamicModal?.remove(); tourDynamicModal = null; }
},

    // --- VISTA LISTA ---
    { target: () => document.getElementById('btnViewMode'), title: 'Vista de lista', text: 'Este botón cambia el árbol visual por una tabla filtrable.', placement: 'bottom' },
    {
        target: () => document.getElementById('listView'),
        title: 'Así se ve',
        text: 'Podés filtrar por semestre, estado, o buscar directamente en la tabla.',
        placement: 'top',
        onEnter: () => { if (viewMode === 'tree') toggleViewMode(); },
        onExit:  () => { if (viewMode === 'list') toggleViewMode(); }
    },


    // --- EXCEL / GUARDAR (solo señalar, no auto-descargar) ---
    {
        target: () => document.getElementById('btnExcel'), title: '⬇️ Descargar',
        text: 'Abre un menú con <strong>4 descargas</strong>: el <strong>plan original</strong> y <strong>tu plan</strong>, cada uno en <strong>PDF</strong> y en <strong>Excel</strong>. Tu plan incluye estados, notas y avance. Pruébalo cuando quieras.',
        placement: 'bottom',
        onEnter: () => document.getElementById('btnExcel')?.classList.add('tour-pulse'),
        onExit:  () => document.getElementById('btnExcel')?.classList.remove('tour-pulse')
    },
    {
        target: () => document.getElementById('btnGuardar'), title: 'Guardar y cargar',
        text: 'Tu progreso se guarda solo en este navegador. Exportá un respaldo .json por si cambiás de navegador o computadora, y cargalo de vuelta con "Cargar" al lado.',
        placement: 'bottom',
        onEnter: () => document.getElementById('btnGuardar')?.classList.add('tour-pulse'),
        onExit:  () => document.getElementById('btnGuardar')?.classList.remove('tour-pulse')
    },

    // --- PERFIL ACADÉMICO ---
    { target: () => document.getElementById('btnProfileToggle'), title: 'Perfil académico', text: 'Este botón abre tu panel de perfil académico.', placement: 'bottom' },
    {
        target: () => document.getElementById('characterSheet'),
        title: 'Así se ve',
        text: 'Tu promedio ponderado, progreso total e historial de cursos.',
        placement: 'left',
        onEnter: () => tourOpenProfileSheet()
    },

    // --- PONDERADO ---
    { target: () => document.getElementById('pondGeneral'), title: '⚖️ Promedio ponderado', text: 'Hacé clic en este número para ver el desglose completo.', placement: 'left' },
    {
        target: () => document.getElementById('pondModal').classList.contains('open') ? document.querySelector('#pondModal .pond-modal') : null,
        title: '⚖️ Así se ve',
        text: 'El peso de cada curso dentro de su semestre, y su aporte a tu nota final.',
        placement: 'left',
        onEnter: () => { tourOpenProfileSheet(); openPondModal(); },
        onExit:  () => closePondModal()
    },

    // --- QUEST LOG ---
    { target: () => document.querySelector('.quest-log-tabs'), title: 'Quest Log', text: 'Estas pestañas alternan entre tu plan y el plan oficial del TEC.', placement: 'left' },
    {
        target: () => document.getElementById('questLogContainer'),
        title: 'Así se ve',
        text: 'Tu historial de cursos, agrupado por semestre.',
        placement: 'left',
        onExit: () => tourCloseProfileSheet()
    },

    // --- REINICIAR (solo señalar) ---
    {
        target: () => document.getElementById('btnReiniciar'), title: '⟲ Reiniciar todo',
        text: 'Borra todo tu progreso de este navegador. Pide confirmación porque es irreversible.',
        placement: 'bottom',
        onEnter: () => document.getElementById('btnReiniciar')?.classList.add('tour-pulse'),
        onExit:  () => document.getElementById('btnReiniciar')?.classList.remove('tour-pulse')
    },

    {
        target: null,
        title: '¡Listo!',
        text: 'Ya conocés cada botón y lo que hace. Repetí el recorrido cuando quieras desde <strong>Tutorial</strong>.',
        placement: 'center'
    }
];

let tourIndex = -1;
let tourSteps = TOUR_STEPS;   // pasos del recorrido activo (Planes de Estudio por defecto)
let tourAlTerminar = null;    // limpieza opcional del recorrido activo (deshacer demos)
let tourEsPlanes = true;      // true: tour de Planes de Estudio; false: otro (ej. Horarios)

// startTour() = tour de Planes de Estudio. Con opciones se puede lanzar otro recorrido:
// startTour({ steps, alTerminar, clave })
function startTour(opciones) {
    const custom = opciones && Array.isArray(opciones.steps) ? opciones : null;
    tourSteps      = custom ? custom.steps : TOUR_STEPS;
    tourAlTerminar = custom ? (custom.alTerminar || null) : null;
    tourEsPlanes   = !custom;
    document.getElementById('tutorialModal').style.display = 'none';
    tourIndex = -1;
    buildTourDOM();
    nextTourStep();
    document.addEventListener('keydown', tourKeyHandler);
}

function buildTourDOM() {
    if (document.getElementById('tourOverlay')) return;
    const wrap = document.createElement('div');
    wrap.id = 'tourOverlay';
    wrap.innerHTML = `
        <div class="tour-frame" id="tourFrameTop"></div>
        <div class="tour-frame" id="tourFrameBottom"></div>
        <div class="tour-frame" id="tourFrameLeft"></div>
        <div class="tour-frame" id="tourFrameRight"></div>
        <div class="tour-spot" id="tourSpot"></div>
        <div class="tour-tooltip" id="tourTooltip">
            <div class="tour-tt-title" id="tourTitle"></div>
            <div class="tour-tt-text" id="tourText"></div>
            <div class="tour-tt-footer">
                <div class="tour-dots" id="tourDots"></div>
                <div class="tour-tt-btns">
                    <button class="tour-btn tour-btn-skip" onclick="endTour()">Saltar</button>
                    <button class="tour-btn tour-btn-back" id="tourBackBtn" onclick="prevTourStep()">← Atrás</button>
                    <button class="tour-btn tour-btn-next" id="tourNextBtn" onclick="nextTourStep()">Siguiente →</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(wrap);
}

function tourKeyHandler(e) {
    if (e.key === 'Escape')    endTour();
    if (e.key === 'ArrowRight') nextTourStep();
    if (e.key === 'ArrowLeft')  prevTourStep();
}

function currentTourStep() { return tourSteps[tourIndex]; }

function nextTourStep() {
    const prevStep = tourSteps[tourIndex];
    if (prevStep && prevStep.onExit) prevStep.onExit();
    tourIndex++;
    if (tourIndex >= tourSteps.length) { endTour(); return; }
    advanceToStep();
}

function prevTourStep() {
    const prevStep = tourSteps[tourIndex];
    if (prevStep && prevStep.onExit) prevStep.onExit();
    tourIndex--;
    if (tourIndex < 0) { endTour(); return; }
    advanceToStep();
}

// Ejecuta la acción real del paso (onEnter) y RECIÉN DESPUÉS busca el elemento
// a resaltar — así el target puede ser algo que la propia acción acaba de crear
// (un modal, un panel abierto, etc.)
function advanceToStep() {
    const step = tourSteps[tourIndex];
    if (step.onEnter) step.onEnter();

    const el = step.target ? step.target() : null;
    if (step.target && !el) { nextTourStep(); return; } // nada que mostrar: saltar
    if (el && step.scroll) el.scrollIntoView({ block: 'center', inline: 'nearest' }); // pasos que lo piden

    setTimeout(() => renderTourStep(el), el ? 300 : 0);
}

function renderTourStep(el) {
    const step = currentTourStep();
    document.getElementById('tourTitle').innerHTML = step.title;
    document.getElementById('tourText').innerHTML  = step.text;
    document.getElementById('tourBackBtn').style.visibility = tourIndex === 0 ? 'hidden' : 'visible';
    document.getElementById('tourNextBtn').textContent = tourIndex === tourSteps.length - 1 ? '¡Entendido! ✓' : 'Siguiente →';

    document.getElementById('tourDots').innerHTML = tourSteps.map((_, i) =>
        `<span class="tour-dot ${i === tourIndex ? 'active' : ''}"></span>`).join('');

    positionTour(el, step.placement || 'bottom');
}

function positionTour(el, placement) {
    const spot    = document.getElementById('tourSpot');
    const tooltip = document.getElementById('tourTooltip');
    const top     = document.getElementById('tourFrameTop');
    const bottom  = document.getElementById('tourFrameBottom');
    const left    = document.getElementById('tourFrameLeft');
    const right   = document.getElementById('tourFrameRight');

    if (!el) {
        spot.style.display = 'none';
        top.style.cssText    = 'top:0; left:0; width:100%; height:100%;';
        bottom.style.cssText = 'display:none;';
        left.style.cssText   = 'display:none;';
        right.style.cssText  = 'display:none;';
        tooltip.style.top       = '50%';
        tooltip.style.left      = '50%';
        tooltip.style.transform = 'translate(-50%, -50%)';
        return;
    }

    const r   = el.getBoundingClientRect();
    const pad = 8;

    spot.style.display = 'block';
    spot.style.top     = `${r.top - pad}px`;
    spot.style.left    = `${r.left - pad}px`;
    spot.style.width   = `${r.width + pad * 2}px`;
    spot.style.height  = `${r.height + pad * 2}px`;

    top.style.cssText    = `top:0; left:0; width:100%; height:${r.top - pad}px;`;
    bottom.style.cssText = `top:${r.bottom + pad}px; left:0; width:100%; height:calc(100% - ${r.bottom + pad}px);`;
    left.style.cssText   = `top:${r.top - pad}px; left:0; width:${r.left - pad}px; height:${r.height + pad * 2}px;`;
    right.style.cssText  = `top:${r.top - pad}px; left:${r.right + pad}px; width:calc(100% - ${r.right + pad}px); height:${r.height + pad * 2}px;`;

    tooltip.style.transform = 'none';
    const ttRect = tooltip.getBoundingClientRect();
    let ttTop, ttLeft;

    if (placement === 'right' && r.right + 20 + ttRect.width < window.innerWidth) {
        ttTop = r.top; ttLeft = r.right + 20;
    } else if (placement === 'left' && r.left - 20 - ttRect.width > 0) {
        ttTop = r.top; ttLeft = r.left - 20 - ttRect.width;
    } else if (placement === 'bottom' && r.bottom + 20 + ttRect.height < window.innerHeight) {
        ttTop = r.bottom + 20; ttLeft = Math.min(Math.max(r.left, 10), window.innerWidth - ttRect.width - 10);
    } else if (r.top - 20 - ttRect.height > 0) {
        ttTop = r.top - 20 - ttRect.height; ttLeft = Math.min(Math.max(r.left, 10), window.innerWidth - ttRect.width - 10);
    } else {
        ttTop = r.bottom + 20; ttLeft = Math.min(Math.max(r.left, 10), window.innerWidth - ttRect.width - 10);
    }
    ttTop = Math.min(Math.max(ttTop, 10), window.innerHeight - ttRect.height - 10);

    tooltip.style.top  = `${ttTop}px`;
    tooltip.style.left = `${ttLeft}px`;
}

function endTour() {
    const step = currentTourStep();
    if (step && step.onExit) step.onExit();
    tourDynamicModal?.remove();
    tourDynamicModal = null;
    document.getElementById('tourOverlay')?.remove();
    document.removeEventListener('keydown', tourKeyHandler);
    tourIndex = -1;
    if (tourAlTerminar) { try { tourAlTerminar(); } catch (e) { /* limpieza best-effort */ } }
    tourAlTerminar = null;
    localStorage.setItem(tourEsPlanes ? 'TecPlanner_TutorialSeen' : 'TecPlanner_TourHorariosSeen', 'true');
    tourSteps = TOUR_STEPS;
    tourEsPlanes = true;
}

window.addEventListener('resize', () => {
    if (tourIndex >= 0) {
        const step = currentTourStep();
        const el   = step && step.target ? step.target() : null;
        positionTour(el, step ? step.placement : 'bottom');
    }
});

// =============================================================================
// INICIALIZACIÓN
// =============================================================================

// Cierra el panel de perfil si se hace clic fuera de él
document.addEventListener('click', (e) => {
    const sheet     = document.getElementById('characterSheet');
    const toggleBtn = document.getElementById('btnProfileToggle');
    if (!sheet || !sheet.classList.contains('open')) return;
    if (sheet.contains(e.target) || (toggleBtn && toggleBtn.contains(e.target))) return;
    if (e.target.closest('#tourOverlay')) return; 
    sheet.classList.remove('open');
});

// =============================================================================
// 20. HOME / INDEX + MODO ACTIVO PERSISTENTE
// =============================================================================

// Editar esta lista para publicar novedades. `id` debe ser único y estable.
const NEWS_ITEMS = [
    { id: 'rediseno-2027', date: '2026-12-31', title: 'Nuevo diseño',
      text: 'Los planes de estudio ahora se organizan por universidad: TEC, UCR y UNA.' },
    { id: 'aperturas', date: '2026-07-22', title: 'Cursos con más datos',
      text: 'Cada tarjeta muestra en qué semestre se suele impartir el curso.' },
];

function getRecommendations() {
    const recos = [];
    if (!localStorage.getItem('TecPlanner_ActiveMajor')) {
        recos.push({ title: 'Elegí tu carrera', text: 'Seleccioná tu plan de estudios para empezar a planificar.', action: () => switchAppMode('arbol') });
    }
    if (!localStorage.getItem('TecPlanner_TutorialSeen')) {
        recos.push({ title: 'Hacé el tour guiado', text: 'Conocé todas las funciones de TecPlanner en 2 minutos.', action: () => { switchAppMode('arbol'); setTimeout(startTour, 300); } });
    }
    return recos;
}

function computeHomeStats() {
    const hasMajor = !!currentMajor;
    const totalCreds = hasMajor ? coursesDB.filter(c => !c.isRetry).reduce((s,c)=>s+c.cred,0) : 0;
    const approvedCreds = hasMajor ? coursesDB.filter(c => c.status === 'aprobado').reduce((s,c)=>s+c.cred,0) : 0;
    const pct = totalCreds > 0 ? Math.round((approvedCreds/totalCreds)*100) : 0;
    const cursando = hasMajor ? coursesDB.filter(c => c.status === 'cursando').length : 0;

    let ponderado = 0, credsConNota = 0, sumaNotas = 0;
    if (hasMajor) {
        coursesDB.forEach(c => {
            if (c.status === 'aprobado' && c.grade && !isNaN(c.grade) && c.grade.toString().trim() !== '') {
                const g = parseFloat(c.grade);
                credsConNota += c.cred;
                sumaNotas += g * c.cred;
            }
        });
        ponderado = credsConNota > 0 ? (sumaNotas / credsConNota) : 0;
    }

    return { hasMajor, totalCreds, approvedCreds, pct, cursando, ponderado };
}

function renderIndexView() {
    const stats = computeHomeStats();
    const majorName = stats.hasMajor ? (careers_information[currentMajor]?.name || currentMajor) : 'Sin carrera';

    // Panel hero: anillo + stats
    const panel = document.getElementById('homeHeroPanel');
    if (panel) {
        panel.innerHTML = `
            <div class="hhp-ring-wrap">
                <div class="hhp-ring" style="--pct:${stats.pct};">
                    <div class="hhp-ring-text">
                        <div class="hhp-ring-pct">${stats.pct}%</div>
                        <div class="hhp-ring-label">Progreso</div>
                    </div>
                </div>
            </div>
            <div class="hhp-stats">
                <div class="hhp-stat">
                    <div class="hhp-stat-num">${majorName}</div>
                    <div class="hhp-stat-label">Carrera activa</div>
                </div>
                <div class="hhp-stat">
                    <div class="hhp-stat-num accent-green">${stats.approvedCreds}<small>/${stats.totalCreds}</small></div>
                    <div class="hhp-stat-label">Créditos aprobados</div>
                </div>
                <div class="hhp-stat">
                    <div class="hhp-stat-num accent-cyan">${stats.cursando} <small>Cursos</small></div>
                    <div class="hhp-stat-label">Cursando ahora</div>
                </div>
                <div class="hhp-stat">
                    <div class="hhp-stat-num accent-amber">${stats.hasMajor && stats.ponderado > 0 ? stats.ponderado.toFixed(1) : '—'}</div>
                    <div class="hhp-stat-label">Promedio ponderado</div>
                </div>
            </div>`;
    }

    // Accesos por universidad
    const features = document.getElementById('homeFeatures');
    if (features) {
        features.innerHTML = [
            ['tec', 'Tecnológico de Costa Rica'],
            ['ucr', 'Universidad de Costa Rica'],
            ['una', 'Universidad Nacional'],
        ].map(([u, nombre]) => {
            const n = document.querySelectorAll(`#panel-${u} .major-card`).length;
            return `<div class="home-feature-card home-feature-big" onclick="abrirCatalogo('${u}')">
                <div class="uni-logo"><img src="img/${u}.png" alt="Logo ${u.toUpperCase()}" onerror="this.parentNode.remove()"></div>
                <div class="hfc-title">${u.toUpperCase()}</div>
                <div class="hfc-desc">${nombre}</div>
                <div class="hfc-cta">${n} ${n === 1 ? 'carrera' : 'carreras'} →</div>
            </div>`;
        }).join('');
    }

    // Novedades
    const newsList = document.getElementById('indexNewsList');
    newsList.innerHTML = NEWS_ITEMS.map(n => `
        <div class="home-news-item">
            <div class="hni-title">${n.title}</div>
            <div class="hni-text">${n.text}</div>
            <div class="hni-date">${n.date}</div>
        </div>`).join('') || `<div class="home-empty">Sin novedades por ahora.</div>`;

    cargarProximasFechas();

    // Recomendaciones
    const recos = getRecommendations();
    const recosList = document.getElementById('indexRecosList');
    recosList.innerHTML = recos.map((r, i) => `
        <div class="home-reco-item" onclick="getRecommendations()[${i}].action()">
            <div>
                <div class="hri-title">${r.title}</div>
                <div class="hri-text">${r.text}</div>
            </div>
        </div>`).join('') || `<div class="home-empty">Estás al día.</div>`;

    const latest = NEWS_ITEMS.length ? NEWS_ITEMS[0].id : null;
    if (latest) localStorage.setItem('TecPlanner_LastSeenNews', latest);
}

// 20c. CALENDARIO DE FECHAS DEL TEC
// Lee scraper/output/calendario.json (lo genera scraper/calendario.js a partir
// del calendario oficial y se actualiza solo). Muestra un calendario mensual
// con los hitos relevantes marcados y, al lado, la agenda de lo que viene o
// lo que cae en el día que se toque.
const CAL_CATEGORIAS = {
    guia:        { color: '#1e3a5f', label: 'Guía y citas' },
    matricula:   { color: '#10b981', label: 'Matrícula' },
    apelaciones: { color: '#f59e0b', label: 'Apelaciones' },
    lectivo:     { color: '#06b6d4', label: 'Lecciones' },
};
// TEC se actualiza solo; UCR se carga a mano desde su PDF anual.
const CAL_ARCHIVOS = { tec: 'scraper/output/calendario.json', ucr: 'scraper/output/calendario_ucr.json' };
const CAL_TIPO_A_CATEGORIA = {
    prematricula: 'matricula', retiro: 'apelaciones',
    guia_horarios: 'guia', cursos_posibles: 'guia', citas_preliminar: 'guia', citas_definitivas: 'guia',
    matricula_ordinaria: 'matricula', matricula_extraordinaria: 'matricula',
    apelaciones_inclusiones: 'apelaciones',
    periodo_lectivo: 'lectivo', evaluaciones_finales: 'lectivo',
};
const CAL_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const CAL_MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const CAL_DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const CAL_AGENDA_MAX = 6;
const CAL_RANGO_CORTO = 14; // rangos más largos (ej. período lectivo) solo marcan su inicio y su fin

const calEstado = { eventos: [], todos: [], anio: 0, mes: 0, seleccionado: null, listo: false, uni: 'tec' };

function fechaHoyCR() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });
}
function diasEntreISO(a, b) {
    return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}
function sumarDiasISO(iso, n) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}
function fechaCortaISO(iso) {
    const [, m, d] = iso.split('-');
    return `${Number(d)} ${CAL_MESES_CORTOS[Number(m) - 1]}`;
}
function isoDe(anio, mes, dia) {
    return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
function escHtmlFechas(t) {
    return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function calCategoria(e) {
    return CAL_TIPO_A_CATEGORIA[e.tipo] || 'guia';
}
// ¿El evento se pinta en este día? Los rangos largos solo en sus extremos.
function calApareceEn(e, iso) {
    if (iso < e.inicio || iso > e.fin) return false;
    return diasEntreISO(e.inicio, e.fin) <= CAL_RANGO_CORTO || iso === e.inicio || iso === e.fin;
}
function calEventosDelDia(iso) {
    return calEstado.eventos.filter(e => calApareceEn(e, iso));
}
function calHayEventosEnMes(anio, mes) {
    const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
    for (let d = 1; d <= dias; d++) if (calEventosDelDia(isoDe(anio, mes, d)).length) return true;
    return false;
}

// --- Periodo lectivo: semana N de M, fase actual (lecciones / evaluaciones / receso) ---
function calPeriodoLectivoEn(iso) {
    return calEstado.eventos.find(e => e.tipo === 'periodo_lectivo' && e.inicio <= iso && iso <= e.fin) || null;
}
function calTotalSemanas(p) {
    return Math.ceil((diasEntreISO(p.inicio, p.fin) + 1) / 7);
}
function calSemanaDe(p, iso) {
    return Math.floor(diasEntreISO(p.inicio, iso) / 7) + 1;
}
function calEsVerano(p) {
    return /verano/i.test(p.etiquetaPeriodo || '');
}
function calDiaSemanaLunes(iso) { // 0 = lunes ... 6 = domingo
    return (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7;
}
function calPlural(n, uno, varios) { return `${n} ${n === 1 ? uno : varios}`; }

// Tarjeta superior: en qué parte del ciclo estamos hoy.
function calHtmlPeriodo(hoy) {
    const lectivos = calEstado.eventos.filter(e => e.tipo === 'periodo_lectivo');
    if (!lectivos.length) return '';

    const p = calPeriodoLectivoEn(hoy);
    const proximo = calEstado.eventos.find(e => e.tipo !== 'periodo_lectivo' && e.inicio > hoy);
    const proximoHtml = proximo
        ? `<div class="tc-per-prox">Próximo hito: <b>${escHtmlFechas(proximo.actividad)}</b> · ${fechaCortaISO(proximo.inicio)} (${diasEntreISO(hoy, proximo.inicio) === 1 ? 'mañana' : 'en ' + diasEntreISO(hoy, proximo.inicio) + ' días'})</div>`
        : '';

    if (p) {
        const total = calTotalSemanas(p);
        const n = calSemanaDe(p, hoy);
        const dow = calDiaSemanaLunes(hoy);
        const restan = diasEntreISO(hoy, p.fin);
        let estado;
        if (n === total) estado = dow >= 5 ? `Terminando la última semana de lecciones` : 'Última semana de lecciones';
        else if (dow >= 5) estado = `Terminando la semana ${n}`;
        else if (dow === 0) estado = `Empieza la semana ${n}`;
        else estado = `Semana ${n} en curso`;
        const segs = Array.from({ length: total }, (_, i) => `<i class="${i + 1 < n ? 'hecha' : i + 1 === n ? 'actual' : ''}"></i>`).join('');
        const pct = Math.round(((diasEntreISO(p.inicio, hoy) + 1) / (diasEntreISO(p.inicio, p.fin) + 1)) * 100);
        return `
            <div class="tc-periodo ${calEsVerano(p) ? 'tc-per-verano' : ''}">
                <div class="tc-per-top">
                    <div>
                        <div class="tc-per-etiqueta">${escHtmlFechas(p.etiquetaPeriodo)} · periodo lectivo</div>
                        <div class="tc-per-semana">Semana <b>${n}</b> <span>de ${total}</span></div>
                        <div class="tc-per-estado">${estado}</div>
                    </div>
                    <div class="tc-per-der">
                        <div class="tc-per-pct">${pct}%</div>
                        <div class="tc-per-fechas">${fechaCortaISO(p.inicio)} – ${fechaCortaISO(p.fin)}<br>${restan === 0 ? 'Último día de lecciones' : 'Quedan ' + calPlural(restan, 'día', 'días')}</div>
                    </div>
                </div>
                <div class="tc-per-segs" style="--n:${total}">${segs}</div>
                ${proximoHtml}
            </div>`;
    }

    // Fuera de lecciones: evaluaciones, preparación o receso
    const ev = calEstado.eventos.find(e => e.tipo === 'evaluaciones_finales' && e.inicio <= hoy && hoy <= e.fin);
    const prep = calEstado.todos.find(e => /^Preparaci[oó]n para evaluaciones/i.test(e.actividad) && e.inicio <= hoy && hoy <= e.fin);
    const siguiente = lectivos.find(e => e.inicio > hoy);
    const anterior = [...lectivos].reverse().find(e => e.fin < hoy);
    let titulo, sub;
    if (ev) {
        titulo = 'Evaluaciones y actividades finales';
        sub = `${escHtmlFechas(ev.etiquetaPeriodo)} · ${fechaCortaISO(ev.inicio)} – ${fechaCortaISO(ev.fin)} · ${diasEntreISO(hoy, ev.fin) === 0 ? 'último día' : 'quedan ' + calPlural(diasEntreISO(hoy, ev.fin), 'día', 'días')}`;
    } else if (prep) {
        titulo = 'Preparación para evaluaciones finales';
        sub = `${escHtmlFechas(prep.etiquetaPeriodo)} · ${fechaCortaISO(prep.inicio)} – ${fechaCortaISO(prep.fin)}`;
    } else if (siguiente) {
        titulo = calEstado.uni === 'ucr' ? 'Próximo ciclo' : 'Receso entre periodos';
        sub = `${escHtmlFechas(siguiente.etiquetaPeriodo)} inicia lecciones el <b>${fechaCortaISO(siguiente.inicio)}</b> (${diasEntreISO(hoy, siguiente.inicio) === 1 ? 'mañana' : 'en ' + diasEntreISO(hoy, siguiente.inicio) + ' días'})`;
    } else if (anterior) {
        titulo = 'Periodo lectivo finalizado';
        sub = `${escHtmlFechas(anterior.etiquetaPeriodo)} terminó el ${fechaCortaISO(anterior.fin)}`;
    } else return '';
    return `
        <div class="tc-periodo tc-per-receso">
            <div class="tc-per-top"><div>
                <div class="tc-per-etiqueta">Estado del ciclo</div>
                <div class="tc-per-semana tc-per-fase">${titulo}</div>
                <div class="tc-per-estado">${sub}</div>
            </div></div>
            ${proximoHtml}
        </div>`;
}

function calHtmlCuadricula(hoy) {
    const { anio, mes, seleccionado } = calEstado;
    const offset = (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7; // semana desde lunes
    const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();

    // Una fila = una semana (lunes a domingo). Al inicio de cada fila va el nº de semana lectiva.
    const numSemana = (isoLunes) => {
        for (let k = 0; k < 7; k++) {
            const iso = sumarDiasISO(isoLunes, k);
            const p = calPeriodoLectivoEn(iso);
            if (p) return calSemanaDe(p, iso);
        }
        return null;
    };
    let celdas = '';
    const abrirFila = (d) => { // d = día del mes (puede ser <= 0 en la primera fila)
        const lunes = sumarDiasISO(isoDe(anio, mes, 1), d - 1);
        const n = numSemana(lunes);
        celdas += `<span class="tc-sem-num">${n ?? ''}</span>`;
    };
    if (offset > 0 || dias > 0) abrirFila(1 - offset);
    for (let i = 0; i < offset; i++) celdas += '<span class="tc-dia tc-vacio"></span>';
    for (let d = 1; d <= dias; d++) {
        const posicion = (offset + d - 1) % 7;
        if (posicion === 0 && d > 1) abrirFila(d);
        const iso = isoDe(anio, mes, d);
        const evs = calEventosDelDia(iso);
        const cats = [...new Set(evs.map(calCategoria))];
        const enBanda = evs.some(e => e.inicio < iso && iso < e.fin && diasEntreISO(e.inicio, e.fin) <= CAL_RANGO_CORTO);
        const lect = calPeriodoLectivoEn(iso);
        const clases = ['tc-dia'];
        if (iso === hoy) clases.push('tc-hoy');
        if (iso === seleccionado) clases.push('tc-sel');
        if (evs.length) clases.push('tc-evento');
        if (enBanda) clases.push('tc-banda');
        let titulo = '';
        if (lect) {
            clases.push(calEsVerano(lect) ? 'tc-lect-verano' : 'tc-lectivo');
            if (iso === lect.inicio) { clases.push('tc-lect-ini'); titulo = `Inicio de lecciones · ${lect.etiquetaPeriodo}`; }
            if (iso === lect.fin)    { clases.push('tc-lect-fin'); titulo = `Fin de lecciones · ${lect.etiquetaPeriodo}`; }
        }
        const puntos = cats.slice(0, 3).map(c => `<i style="background:${CAL_CATEGORIAS[c].color};box-shadow:0 0 6px ${CAL_CATEGORIAS[c].color}"></i>`).join('');
        const aria = `${d} de ${CAL_MESES[mes]}${lect ? ', semana ' + calSemanaDe(lect, iso) + ' de ' + calTotalSemanas(lect) : ''}${evs.length ? ', ' + evs.length + (evs.length === 1 ? ' evento' : ' eventos') : ''}`;
        celdas += `<button type="button" class="${clases.join(' ')}" data-iso="${iso}" aria-label="${aria}"${titulo ? ` title="${titulo}"` : ''}><b>${d}</b><span class="tc-puntos">${puntos}</span></button>`;
    }

    const flecha = (dir, d) => `<button type="button" class="tc-nav" data-accion="${dir}" aria-label="${dir === 'prev' ? 'Mes anterior' : 'Mes siguiente'}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></button>`;
    const leyenda = Object.values(CAL_CATEGORIAS).map(c => `<span><i style="background:${c.color}"></i>${c.label}${calEstado.uni === 'ucr' && c === CAL_CATEGORIAS.apelaciones ? ' y retiro' : ''}</span>`).join('')
        + '<span><i class="tc-ley-cuad tc-ley-lectivo"></i>Periodo lectivo</span>'
        + '<span><i class="tc-ley-cuad tc-ley-verano"></i>Lectivo de verano</span>'
        + '<span><i class="tc-ley-marca">▶</i>Inicio</span><span><i class="tc-ley-marca">■</i>Fin</span>';
    const hoyEsteMes = hoy.slice(0, 7) === `${anio}-${String(mes + 1).padStart(2, '0')}`;

    return `
        <div class="tc-mes">
            ${flecha('prev', 'M15 18l-6-6 6-6')}
            <div class="tc-mes-titulo">${CAL_MESES[mes]} <span>${anio}</span>${hoyEsteMes ? '' : '<button type="button" class="tc-hoy-btn" data-accion="hoy">Hoy</button>'}</div>
            ${flecha('next', 'M9 18l6-6-6-6')}
        </div>
        <div class="tc-semana"><span class="tc-sem-num">Sem</span>${CAL_DIAS.map(d => `<span>${d}</span>`).join('')}</div>
        <div class="tc-grid">${celdas}</div>
        <div class="tc-leyenda">${leyenda}</div>`;
}

function calHtmlAgenda(hoy) {
    const { seleccionado } = calEstado;
    let titulo, lista;
    if (seleccionado) {
        const [, m, d] = seleccionado.split('-');
        const lect = calPeriodoLectivoEn(seleccionado);
        titulo = `${Number(d)} de ${CAL_MESES[Number(m) - 1].toLowerCase()}` + (lect ? ` · Semana ${calSemanaDe(lect, seleccionado)}` : '');
        lista = calEventosDelDia(seleccionado);
    } else {
        titulo = 'Lo que viene';
        lista = calEstado.eventos.filter(e => e.fin >= hoy).slice(0, CAL_AGENDA_MAX);
    }

    const items = lista.map(e => {
        const cat = CAL_CATEGORIAS[calCategoria(e)];
        const enCurso = e.inicio <= hoy;
        let cuando;
        if (e.fin < hoy) cuando = 'Finalizó';
        else if (enCurso) cuando = e.inicio === e.fin ? 'Hoy' : 'En curso';
        else {
            const n = diasEntreISO(hoy, e.inicio);
            cuando = n === 1 ? 'Mañana' : `En ${n} días`;
        }
        let rango = e.inicio === e.fin ? fechaCortaISO(e.inicio) : `${fechaCortaISO(e.inicio)} – ${fechaCortaISO(e.fin)}`;
        let nombre = e.actividad;
        if (e.tipo === 'periodo_lectivo') {
            const ref = seleccionado || hoy;
            nombre = ref === e.inicio ? 'Inicio del periodo lectivo' : ref === e.fin ? 'Fin del periodo lectivo' : 'Periodo lectivo (lecciones)';
            const tot = calTotalSemanas(e);
            rango += ` · ${tot} semanas`;
            if (e.inicio <= ref && ref <= e.fin) rango += ` · hoy semana ${calSemanaDe(e, ref)}`;
        }
        return `
            <div class="tc-item" style="--tc-color:${cat.color}">
                <div class="tc-item-top">
                    <span class="tc-item-titulo">${escHtmlFechas(nombre)}</span>
                    <span class="tc-pill">${cuando}</span>
                </div>
                <div class="tc-item-sub">${escHtmlFechas(e.etiquetaPeriodo)} · ${rango}</div>
            </div>`;
    }).join('') || '<div class="home-empty">Nada marcado para este día.</div>';

    const volver = seleccionado ? '<button type="button" class="tc-volver" data-accion="limpiar">Ver lo que viene</button>' : '';
    return `<div class="tc-agenda-titulo"><span>${titulo}</span>${volver}</div><div class="tc-agenda-lista">${items}</div>`;
}

function renderCalendarioTEC() {
    const cont = document.getElementById('homeCalendario');
    if (!cont) return;
    const hoy = fechaHoyCR();
    cont.innerHTML = `${calHtmlPeriodo(hoy)}<div class="tc-cuadricula">${calHtmlCuadricula(hoy)}</div><div class="tc-agenda">${calHtmlAgenda(hoy)}</div>`;

    if (!calEstado.listo) {
        calEstado.listo = true;
        cont.addEventListener('click', ev => {
            const el = ev.target.closest('[data-accion], [data-iso]');
            if (!el) return;
            const accion = el.dataset.accion;
            if (accion === 'prev' || accion === 'next') {
                calEstado.mes += accion === 'next' ? 1 : -1;
                if (calEstado.mes < 0) { calEstado.mes = 11; calEstado.anio--; }
                if (calEstado.mes > 11) { calEstado.mes = 0; calEstado.anio++; }
            } else if (accion === 'limpiar') {
                calEstado.seleccionado = null;
            } else if (accion === 'hoy') {
                const h = fechaHoyCR();
                calEstado.anio = Number(h.slice(0, 4));
                calEstado.mes = Number(h.slice(5, 7)) - 1;
                calEstado.seleccionado = null;
            } else if (el.dataset.iso) {
                calEstado.seleccionado = calEstado.seleccionado === el.dataset.iso ? null : el.dataset.iso;
            }
            renderCalendarioTEC();
        });
    }
}

function calUniInicial() {
    let guardada = null;
    try { guardada = localStorage.getItem('TecPlanner_CalUni'); } catch (e) {}
    if (CAL_ARCHIVOS[guardada]) return guardada;
    return currentMajor && universidadDe(currentMajor) === 'UCR' ? 'ucr' : 'tec';
}

function elegirCalendario(uni) {
    try { localStorage.setItem('TecPlanner_CalUni', uni); } catch (e) {}
    cargarProximasFechas(uni);
}

async function cargarProximasFechas(uni = calUniInicial()) {
    calEstado.uni = uni;
    document.querySelectorAll('.tc-uni').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cal === uni)));
    const seccion = document.getElementById('homeFechasSection');
    if (!seccion) return;

    try {
        const res = await fetch(CAL_ARCHIVOS[uni], { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const { eventos } = await res.json();
        if (uni !== calEstado.uni) return; // se cambió de universidad mientras cargaba

        calEstado.todos = eventos;
        calEstado.eventos = eventos
            .filter(e => e.relevante)
            .sort((x, y) => x.inicio.localeCompare(y.inicio) || x.actividad.localeCompare(y.actividad));
        if (calEstado.eventos.length === 0) { seccion.style.display = 'none'; return; }

        // Mes inicial: el actual; si no tiene nada marcado, el del próximo evento.
        const hoy = fechaHoyCR();
        calEstado.anio = Number(hoy.slice(0, 4));
        calEstado.mes = Number(hoy.slice(5, 7)) - 1;
        if (!calHayEventosEnMes(calEstado.anio, calEstado.mes) && !calPeriodoLectivoEn(hoy)) {
            const proximo = calEstado.eventos.find(e => e.inicio >= hoy) || calEstado.eventos.find(e => e.fin >= hoy);
            if (proximo) { calEstado.anio = Number(proximo.inicio.slice(0, 4)); calEstado.mes = Number(proximo.inicio.slice(5, 7)) - 1; }
        }
        calEstado.seleccionado = null;

        seccion.style.display = '';
        renderCalendarioTEC();
    } catch (err) {
        if (uni !== calEstado.uni) return;
        // Si falla otra universidad, se vuelve al TEC; si no, la sección quedaría oculta para siempre.
        if (uni !== 'tec') {
            try { localStorage.removeItem('TecPlanner_CalUni'); } catch (e) {}
            return cargarProximasFechas('tec');
        }
        // Sin calendario (archivo ausente o sin red): la sección simplemente no se muestra.
        seccion.style.display = 'none';
    }
}

// Abre el catálogo de carreras en la universidad pedida
function abrirCatalogo(uni) {
    mostrarUniversidad(uni || (currentMajor ? universidadDe(currentMajor).toLowerCase() : 'tec'));
    switchAppMode('catalogo');
}

function switchAppMode(mode) {
    if (mode === 'arbol' && !currentMajor) mode = 'catalogo';
    if (!['index', 'arbol', 'catalogo'].includes(mode)) mode = 'index';

    localStorage.setItem('TecPlanner_LastMode', mode);

    document.getElementById('indexView').style.display   = mode === 'index' ? '' : 'none';
    document.getElementById('catalogView').style.display = mode === 'catalogo' ? '' : 'none';
    document.querySelector('.hud-panel').style.display   = mode === 'arbol' ? 'flex' : 'none';
    document.querySelector('.game-area').style.display   = mode === 'arbol' && viewMode !== 'list' ? 'block' : 'none';
    document.getElementById('listView').style.display    = mode === 'arbol' && viewMode === 'list' ? 'block' : 'none';
    if (mode !== 'arbol') document.getElementById('characterSheet').classList.remove('open');

    document.getElementById('navIndex').classList.toggle('active', mode === 'index');
    document.getElementById('navPlanes').classList.toggle('active', mode !== 'index');

    if (mode === 'arbol') { setTimeout(drawConnections, 50); setTimeout(drawConnections, 300); }
    if (mode === 'index') renderIndexView();

    actualizarHashParaModo(mode);
}

let cambiandoHashInternamente = false;
 
function actualizarHashParaModo(mode) {
    cambiandoHashInternamente = true;
    location.hash = '/' + mode;
    setTimeout(() => { cambiandoHashInternamente = false; }, 0);
}
 
window.addEventListener('hashchange', () => {
    if (cambiandoHashInternamente) return;
    const modo = location.hash.replace(/^#\/?/, '');
    switchAppMode(modo);
});

// Al cargar: restaurar el modo donde el usuario se quedó (default: index)
document.addEventListener('DOMContentLoaded', () => {
        bootSystem();
        const modoDesdeHash = location.hash.replace(/^#\/?/, '');
        const modoValido = ['index', 'arbol', 'catalogo'].includes(modoDesdeHash);
        const lastMode = modoValido ? modoDesdeHash : (localStorage.getItem('TecPlanner_LastMode') || 'index');
        switchAppMode(lastMode);
    });
