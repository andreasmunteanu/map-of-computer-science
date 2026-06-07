const panel = document.getElementById("panel-content");
const resetBtn = document.getElementById("resetBtn");
const drawer = document.getElementById("infoDrawer");
const drawerCloseBtn = document.getElementById("drawerCloseBtn");
const viewport = document.getElementById("cityViewport");
const transformLayer = document.getElementById("cityTransform");
const zoomInBtn = document.getElementById("zoomInBtn");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const zoomResetBtn = document.getElementById("zoomResetBtn");
const modal = document.getElementById("infoModal");
const modalContent = document.getElementById("modal-content");
const modalCloseBtn = document.getElementById("modalCloseBtn");
const mapActivationHint = document.getElementById("mapActivationHint");
const mapCard = document.querySelector(".map-card");
const cityWrap = document.querySelector(".city-wrap");
let mapIsActive = false;

let mapState = {
  scale: 0.78,
  x: 80,
  y: 20,
  minScale: 0.45,
  maxScale: 2.2
};

let isDragging = false;
let dragStart = { x: 0, y: 0 };
let startTransform = { x: 0, y: 0 };
const pointers = new Map();
let pinchStartDistance = 0;
let pinchStartScale = 1;
let pinchStartCenter = { x: 0, y: 0 };
let pinchStartTransform = { x: 0, y: 0 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function applyMapTransform() {
  if (!transformLayer) return;
  mapState.scale = clamp(mapState.scale, mapState.minScale, mapState.maxScale);
  transformLayer.style.transform = `translate(${mapState.x}px, ${mapState.y}px) scale(${mapState.scale})`;
  if (zoomResetBtn) zoomResetBtn.textContent = `${Math.round(mapState.scale * 100)}%`;
}

function zoomAt(clientX, clientY, nextScale) {
  const rect = viewport.getBoundingClientRect();
  const oldScale = mapState.scale;
  const newScale = clamp(nextScale, mapState.minScale, mapState.maxScale);
  const px = clientX - rect.left;
  const py = clientY - rect.top;

  const worldX = (px - mapState.x) / oldScale;
  const worldY = (py - mapState.y) / oldScale;

  mapState.scale = newScale;
  mapState.x = px - worldX * newScale;
  mapState.y = py - worldY * newScale;
  applyMapTransform();
}

function zoomBy(factor) {
  const rect = viewport.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, mapState.scale * factor);
}

function resetMapTransform() {
  const rect = viewport.getBoundingClientRect();
  mapState.scale = Math.min(0.88, Math.max(0.52, rect.width / 1850));
  mapState.x = Math.max(18, (rect.width - 1800 * mapState.scale) / 2);
  mapState.y = Math.max(10, (rect.height - 980 * mapState.scale) / 2);
  applyMapTransform();
}

function openDrawer() {
  if (!modal || !modalContent) return;
  modalContent.innerHTML = panel.innerHTML;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  if (modal) {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }
  if (drawer) {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }
}

function activateMap() {
  if (mapIsActive) return;
  mapIsActive = true;
  viewport?.classList.add("map-active");
  mapCard?.classList.add("map-active");
}

function isMapFeature(target) {
  return Boolean(target?.closest?.("[data-area], [data-connection], .map-controls, .activation-hint"));
}

function pointerDistance() {
  const values = [...pointers.values()];
  if (values.length < 2) return 0;
  return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y);
}

function pointerCenter() {
  const values = [...pointers.values()];
  return {
    x: (values[0].x + values[1].x) / 2,
    y: (values[0].y + values[1].y) / 2
  };
}

if (viewport) {
  viewport.addEventListener("wheel", event => {
    if (!mapIsActive) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    zoomAt(event.clientX, event.clientY, mapState.scale * factor);
  }, { passive: false });

  viewport.addEventListener("pointerdown", event => {
    if (!mapIsActive) {
      activateMap();
      return;
    }

    // Keep districts, roads, bridges, and landmarks clickable after pan/zoom.
    // Panning starts only on empty map space.
    if (isMapFeature(event.target)) {
      return;
    }

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    viewport.setPointerCapture(event.pointerId);

    if (pointers.size === 1) {
      isDragging = true;
      dragStart = { x: event.clientX, y: event.clientY };
      startTransform = { x: mapState.x, y: mapState.y };
      viewport.classList.add("dragging");
    }

    if (pointers.size === 2) {
      pinchStartDistance = pointerDistance();
      pinchStartScale = mapState.scale;
      pinchStartCenter = pointerCenter();
      pinchStartTransform = { x: mapState.x, y: mapState.y };
      isDragging = false;
    }
  });

  viewport.addEventListener("pointermove", event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size === 2) {
      const distance = pointerDistance();
      if (!distance || !pinchStartDistance) return;
      const center = pointerCenter();
      const scaleFactor = distance / pinchStartDistance;
      const nextScale = clamp(pinchStartScale * scaleFactor, mapState.minScale, mapState.maxScale);

      mapState.x = pinchStartTransform.x + (center.x - pinchStartCenter.x);
      mapState.y = pinchStartTransform.y + (center.y - pinchStartCenter.y);
      zoomAt(center.x, center.y, nextScale);
      return;
    }

    if (isDragging && pointers.size === 1) {
      mapState.x = startTransform.x + (event.clientX - dragStart.x);
      mapState.y = startTransform.y + (event.clientY - dragStart.y);
      applyMapTransform();
    }
  });

  const endPointer = event => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) {
      isDragging = false;
      viewport.classList.remove("dragging");
    }
    if (pointers.size === 1) {
      const remaining = [...pointers.values()][0];
      dragStart = { x: remaining.x, y: remaining.y };
      startTransform = { x: mapState.x, y: mapState.y };
      isDragging = true;
    }
  };

  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);
  viewport.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse" && isDragging) endPointer(event);
  });
}

mapActivationHint?.addEventListener("click", event => {
  event.stopPropagation();
  activateMap();
});
zoomInBtn?.addEventListener("click", () => {
  activateMap();
  zoomBy(1.18);
});
zoomOutBtn?.addEventListener("click", () => {
  activateMap();
  zoomBy(0.84);
});
zoomResetBtn?.addEventListener("click", () => {
  activateMap();
  resetMapTransform();
});
drawerCloseBtn?.addEventListener("click", closeDrawer);
modalCloseBtn?.addEventListener("click", closeDrawer);
modal?.addEventListener("click", event => {
  if (event.target === modal) closeDrawer();
});
window.addEventListener("keydown", event => {
  if (event.key === "Escape") closeDrawer();
});
window.addEventListener("resize", resetMapTransform);
window.addEventListener("load", resetMapTransform);
applyMapTransform();

const areas = {
  "ai": {
    "title": "AI Center",
    "subtitle": "The central district: systems that perceive, reason, learn, communicate, plan, and act under uncertainty.",
    "tags": [
      "core area",
      "agents",
      "reasoning",
      "learning"
    ],
    "activities": {
      "Theory": "search, planning, knowledge representation, probabilistic reasoning, constraint satisfaction, learning theory, and agent models",
      "Experiment": "benchmark evaluation, ablation studies, simulation, human evaluation, robustness testing, and comparison against baselines",
      "Design": "intelligent agents, decision-support tools, recommender systems, assistants, autonomous components, and human-in-the-loop AI systems"
    },
    "connections": [
      "Depends on algorithms, logic, probability, statistics, data, software systems, and scalable infrastructure.",
      "Influences NLP, computer vision, robotics, cybersecurity, HCI, education, science, medicine, and business.",
      "Combines symbolic approaches such as logic and planning with data-driven machine learning approaches."
    ],
    "problems": [
      "Explainability: a doctor or teacher may need an understandable reason for an AI recommendation, not only a score.",
      "Alignment and control: intelligent systems should pursue intended goals while respecting human constraints and values.",
      "Robustness: models that work in a benchmark can fail when the data, users, or environment changes."
    ],
    "people": [
      "Alan Turing",
      "John McCarthy",
      "Marvin Minsky",
      "Allen Newell",
      "Herbert A. Simon",
      "Judea Pearl",
      "Stuart Russell"
    ],
    "venues": [
      "AAAI",
      "IJCAI",
      "Artificial Intelligence",
      "Journal of Artificial Intelligence Research",
      "Communications of the ACM"
    ]
  },
  "theory": {
    "title": "Theory Quarter",
    "subtitle": "The mathematical foundation of Computer Science: models, algorithms, proofs, and limits.",
    "tags": [
      "algorithms",
      "complexity",
      "logic",
      "formal models"
    ],
    "activities": {
      "Theory": "computability, automata, formal languages, complexity classes, algorithmic analysis, graph theory, logic, and proof techniques",
      "Experiment": "empirical algorithmics, solver comparisons, randomized trials, and performance studies on real workloads",
      "Design": "efficient algorithms, data structures, formal specifications, verification methods, and cryptographic protocols"
    },
    "connections": [
      "AI uses search, logic, optimization, probability, and complexity theory.",
      "Cybersecurity depends on cryptographic assumptions, reductions, and formal reasoning.",
      "Software engineering uses formal methods and program analysis to reason about correctness."
    ],
    "problems": [
      "P vs NP: are problems whose solutions are easy to check also easy to solve?",
      "Lower bounds: proving that no algorithm can do substantially better is often harder than finding an algorithm.",
      "Verification at scale: how can we prove important software properties without making the proof process impractical?"
    ],
    "people": [
      "Alan Turing",
      "Alonzo Church",
      "Donald Knuth",
      "Edsger Dijkstra",
      "Stephen Cook",
      "Richard Karp",
      "Robert Tarjan",
      "Leslie Valiant"
    ],
    "venues": [
      "STOC",
      "FOCS",
      "SODA",
      "ICALP",
      "Journal of the ACM",
      "ACM Transactions on Algorithms"
    ]
  },
  "quantum": {
    "title": "Quantum Computing Heights",
    "subtitle": "A frontier district where computation uses quantum states, interference, and measurement.",
    "tags": [
      "qubits",
      "complexity",
      "algorithms",
      "post-quantum security"
    ],
    "activities": {
      "Theory": "quantum complexity, quantum algorithms, quantum information, entanglement, and error-correction theory",
      "Experiment": "testing quantum devices, measuring noise, simulating circuits, and evaluating small-scale demonstrations",
      "Design": "quantum circuits, hybrid quantum-classical workflows, error-correcting codes, and quantum-safe cryptographic transitions"
    },
    "connections": [
      "Connects to theory through computational models, complexity, and algorithm design.",
      "Connects to cybersecurity through quantum attacks and post-quantum cryptography.",
      "Connects to systems because useful quantum computation depends on hardware control, compilation, and error correction."
    ],
    "problems": [
      "Fault tolerance: quantum information is fragile and errors accumulate quickly.",
      "Quantum advantage: identifying tasks where quantum devices clearly outperform classical alternatives is difficult.",
      "Post-quantum transition: deployed cryptographic infrastructure must be migrated carefully and safely."
    ],
    "people": [
      "Richard Feynman",
      "David Deutsch",
      "Peter Shor",
      "Lov Grover",
      "John Preskill",
      "Umesh Vazirani"
    ],
    "venues": [
      "QIP",
      "TQC",
      "Quantum",
      "PRX Quantum",
      "npj Quantum Information"
    ]
  },
  "ethics": {
    "title": "Ethics & Society Square",
    "subtitle": "The public square where computing meets people, institutions, law, values, and social consequences.",
    "tags": [
      "impact",
      "fairness",
      "accountability",
      "governance"
    ],
    "activities": {
      "Theory": "fairness definitions, accountability frameworks, privacy concepts, philosophy of technology, and responsible innovation models",
      "Experiment": "bias audits, impact assessments, user studies, red-team evaluations, and documentation reviews",
      "Design": "transparent interfaces, governance processes, human oversight, consent mechanisms, and safer deployment practices"
    },
    "connections": [
      "AI and data science can affect real people, so technical performance is not enough.",
      "Cybersecurity and privacy are both technical and social responsibilities.",
      "HCI helps translate ethical goals into systems that users can understand and control."
    ],
    "problems": [
      "Fairness: one system can be accurate on average while harming a smaller group.",
      "Accountability: when an automated decision causes harm, responsibility can be distributed across designers, deployers, and institutions.",
      "Transparency: explanations must be useful without exposing private data or overwhelming users."
    ],
    "people": [
      "Norbert Wiener",
      "Helen Nissenbaum",
      "Batya Friedman",
      "Timnit Gebru",
      "Safiya Noble",
      "Emily M. Bender"
    ],
    "venues": [
      "ACM FAccT",
      "AIES",
      "CHI",
      "Ethics and Information Technology",
      "Big Data & Society"
    ]
  },
  "nlp": {
    "title": "NLP Library",
    "subtitle": "The district of language, text, speech, meaning, translation, retrieval, and dialogue.",
    "tags": [
      "language",
      "text",
      "speech",
      "semantics"
    ],
    "activities": {
      "Theory": "formal language, syntax, semantics, pragmatics, information retrieval, representation learning, and language modeling",
      "Experiment": "translation evaluation, question-answering benchmarks, human preference studies, error analysis, and factuality tests",
      "Design": "search systems, translators, summarizers, speech interfaces, writing assistants, chatbots, and information extraction tools"
    },
    "connections": [
      "Depends on AI, machine learning, linguistics, data, information retrieval, and HCI.",
      "Connects to ethics because language systems can generate misinformation, stereotypes, or privacy leaks.",
      "Uses cloud and distributed systems for large-scale training, indexing, and deployment."
    ],
    "problems": [
      "Grounding: fluent text does not guarantee that a system understands the real world.",
      "Hallucination: a model may produce confident but false information.",
      "Low-resource languages: many languages lack the large datasets and tools available for English."
    ],
    "people": [
      "Karen Spärck Jones",
      "Noam Chomsky",
      "Kenneth Church",
      "Christopher Manning",
      "Dan Jurafsky",
      "Emily M. Bender"
    ],
    "venues": [
      "ACL",
      "EMNLP",
      "NAACL",
      "EACL",
      "Transactions of the ACL",
      "Computational Linguistics"
    ]
  },
  "robotics": {
    "title": "Robotics Works",
    "subtitle": "The district where perception, planning, control, hardware, and physical action meet.",
    "tags": [
      "sensors",
      "control",
      "planning",
      "embodiment"
    ],
    "activities": {
      "Theory": "motion planning, control theory, probabilistic robotics, reinforcement learning, localization, and multi-agent coordination",
      "Experiment": "robot trials, simulation, sensor testing, navigation benchmarks, and real-world deployment studies",
      "Design": "autonomous robots, drones, industrial robots, assistive robots, mobile manipulators, and safety controllers"
    },
    "connections": [
      "Uses AI for planning, learning, and decision-making.",
      "Uses computer vision and sensors for perception.",
      "Depends on software engineering, operating systems, hardware, safety engineering, and HCI."
    ],
    "problems": [
      "Real-world uncertainty: physical environments are messy, dynamic, and hard to model completely.",
      "Sim-to-real transfer: behavior learned in simulation may fail on real hardware.",
      "Human safety: robots must operate near people without creating unacceptable risk."
    ],
    "people": [
      "Rodney Brooks",
      "Sebastian Thrun",
      "Cynthia Breazeal",
      "Ruzena Bajcsy",
      "Jean-Claude Latombe"
    ],
    "venues": [
      "ICRA",
      "IROS",
      "RSS",
      "IEEE Transactions on Robotics",
      "Autonomous Robots"
    ]
  },
  "ml": {
    "title": "Machine Learning District",
    "subtitle": "Algorithms and systems that improve performance by learning patterns from data and feedback.",
    "tags": [
      "learning",
      "prediction",
      "models",
      "benchmarks"
    ],
    "activities": {
      "Theory": "statistical learning theory, optimization, generalization, representation learning, Bayesian methods, and reinforcement learning",
      "Experiment": "training models, comparing baselines, validation, ablation studies, robustness testing, and benchmark reporting",
      "Design": "classifiers, recommenders, forecasting systems, anomaly detectors, speech/image tools, and MLOps pipelines"
    },
    "connections": [
      "Depends on data science, statistics, algorithms, databases, and distributed/cloud computing.",
      "Powers NLP, computer vision, robotics, cybersecurity detection, and scientific discovery.",
      "Raises ethical and social questions about bias, accountability, automation, and surveillance."
    ],
    "problems": [
      "Generalization: a model trained on past data may fail on new populations or changing environments.",
      "Data efficiency: many models require far more examples than humans need for similar tasks.",
      "Robustness and bias: small input changes or unbalanced data can produce unreliable or unfair behavior."
    ],
    "people": [
      "Vladimir Vapnik",
      "Leslie Valiant",
      "Leo Breiman",
      "Geoffrey Hinton",
      "Yann LeCun",
      "Yoshua Bengio",
      "Fei-Fei Li"
    ],
    "venues": [
      "NeurIPS",
      "ICML",
      "ICLR",
      "JMLR",
      "Transactions on Machine Learning Research"
    ]
  },
  "vision": {
    "title": "Computer Vision Gallery",
    "subtitle": "The district of images, video, geometry, perception, and visual understanding.",
    "tags": [
      "images",
      "video",
      "3D",
      "perception"
    ],
    "activities": {
      "Theory": "image formation, geometry, pattern recognition, optimization, representation learning, and 3D reconstruction",
      "Experiment": "object detection benchmarks, segmentation tests, tracking evaluation, robustness studies, and dataset audits",
      "Design": "medical imaging systems, autonomous vehicle perception, visual search, inspection tools, and augmented-reality components"
    },
    "connections": [
      "Depends on machine learning, data, geometry, graphics, and optimization.",
      "Supports robotics, medical AI, security, scientific imaging, and HCI.",
      "Connects to ethics through surveillance, privacy, consent, and bias."
    ],
    "problems": [
      "Robustness: visual systems can fail under unusual lighting, occlusion, weather, or camera conditions.",
      "Dataset bias: performance may degrade for underrepresented environments or groups.",
      "3D understanding: inferring physical structure and causality from images remains difficult."
    ],
    "people": [
      "David Marr",
      "Takeo Kanade",
      "Jitendra Malik",
      "Fei-Fei Li",
      "Andrew Zisserman"
    ],
    "venues": [
      "CVPR",
      "ICCV",
      "ECCV",
      "International Journal of Computer Vision",
      "IEEE TPAMI"
    ]
  },
  "data": {
    "title": "Data Science Market",
    "subtitle": "The district of evidence: collecting, cleaning, modeling, interpreting, and visualizing data.",
    "tags": [
      "data",
      "statistics",
      "pipelines",
      "visualization"
    ],
    "activities": {
      "Theory": "statistics, probability, causal inference, data modeling, information theory, and uncertainty quantification",
      "Experiment": "exploratory analysis, hypothesis testing, reproducibility checks, data audits, and visualization evaluation",
      "Design": "dashboards, data pipelines, analytics systems, decision-support tools, and reproducible notebooks"
    },
    "connections": [
      "Machine learning depends on reliable datasets and careful evaluation.",
      "Databases provide storage, retrieval, indexing, and transaction support.",
      "Ethics matters because data often represents people, communities, institutions, and power relations."
    ],
    "problems": [
      "Data quality: missing, biased, duplicated, or poorly documented data can invalidate conclusions.",
      "Reproducibility: another team should be able to understand and verify the analysis.",
      "Privacy: useful patterns should be extracted without exposing sensitive information."
    ],
    "people": [
      "John Tukey",
      "C. R. Rao",
      "George Box",
      "Leo Breiman",
      "Hadley Wickham",
      "Daphne Koller"
    ],
    "venues": [
      "KDD",
      "ICDM",
      "IEEE VIS",
      "Journal of Data Science",
      "Harvard Data Science Review"
    ]
  },
  "database": {
    "title": "Database Archive",
    "subtitle": "The district that stores, organizes, retrieves, protects, and governs information.",
    "tags": [
      "storage",
      "queries",
      "transactions",
      "information"
    ],
    "activities": {
      "Theory": "relational algebra, query optimization, transaction theory, consistency, indexing, and data models",
      "Experiment": "database benchmarks, query performance tests, workload analysis, fault injection, and scalability studies",
      "Design": "relational databases, NoSQL systems, data warehouses, indexing structures, stream processing, and data governance tools"
    },
    "connections": [
      "Data science depends on databases for reliable data access and provenance.",
      "Software engineering uses databases in most persistent applications.",
      "Distributed systems influence modern cloud databases, replication, and consistency."
    ],
    "problems": [
      "Consistency vs availability: distributed databases must balance competing requirements under failure.",
      "Query optimization: finding an efficient execution plan is complex and workload-dependent.",
      "Data governance: stored information must remain accurate, secure, auditable, and legally usable."
    ],
    "people": [
      "Edgar F. Codd",
      "Jim Gray",
      "Michael Stonebraker",
      "Patricia Selinger",
      "M. Tamer Özsu"
    ],
    "venues": [
      "SIGMOD",
      "VLDB",
      "ICDE",
      "PODS",
      "ACM Transactions on Database Systems"
    ]
  },
  "cloud": {
    "title": "Cloud & Distributed Harbor",
    "subtitle": "The infrastructure district where computation, storage, and services scale across many machines.",
    "tags": [
      "distributed systems",
      "cloud",
      "parallelism",
      "fault tolerance"
    ],
    "activities": {
      "Theory": "distributed algorithms, consensus, consistency, fault tolerance, scheduling, concurrency, and parallel models",
      "Experiment": "load testing, performance benchmarks, fault injection, scalability studies, and energy measurements",
      "Design": "cloud platforms, microservices, distributed databases, stream processors, parallel training systems, and high-performance computing workflows"
    },
    "connections": [
      "Large AI and machine learning systems depend on distributed computation and storage.",
      "Data science uses cloud storage, distributed processing, and workflow orchestration.",
      "Security is essential because distributed systems expand the attack surface."
    ],
    "problems": [
      "Fault tolerance: systems should continue operating when machines, networks, or services fail.",
      "Consistency: distributed components must coordinate despite latency and partial failure.",
      "Energy and cost: large-scale computation has financial and environmental consequences."
    ],
    "people": [
      "Leslie Lamport",
      "Jim Gray",
      "Barbara Liskov",
      "Jeff Dean",
      "Sanjay Ghemawat",
      "Matei Zaharia"
    ],
    "venues": [
      "SOSP",
      "OSDI",
      "EuroSys",
      "USENIX ATC",
      "SC",
      "IEEE TPDS"
    ]
  },
  "systems": {
    "title": "Operating Systems Terminal",
    "subtitle": "The district that manages processes, memory, files, devices, isolation, and shared resources.",
    "tags": [
      "OS",
      "concurrency",
      "resources",
      "runtime"
    ],
    "activities": {
      "Theory": "scheduling, synchronization, memory models, concurrency, resource allocation, and protection mechanisms",
      "Experiment": "kernel benchmarks, profiling, stress testing, trace analysis, and fault studies",
      "Design": "operating systems, containers, virtualization, file systems, drivers, and runtime environments"
    },
    "connections": [
      "Cloud systems build on operating systems, virtualization, containers, and resource scheduling.",
      "Cybersecurity depends on isolation, permissions, memory protection, and secure kernels.",
      "Software engineering relies on operating system APIs, runtimes, and deployment environments."
    ],
    "problems": [
      "Concurrency bugs: race conditions and deadlocks can be rare, nondeterministic, and hard to reproduce.",
      "Isolation: one process or container should not compromise another.",
      "Performance vs fairness: resource management must balance speed, responsiveness, and reliability."
    ],
    "people": [
      "Dennis Ritchie",
      "Ken Thompson",
      "Butler Lampson",
      "Andrew Tanenbaum",
      "Linus Torvalds",
      "Maurice Bach"
    ],
    "venues": [
      "SOSP",
      "OSDI",
      "USENIX ATC",
      "ACM Transactions on Computer Systems"
    ]
  },
  "uvt": {
    "title": "UVT Local Hub",
    "subtitle": "The local dimension: Department of Computer Science at the West University of Timișoara.",
    "tags": [
      "local",
      "UVT",
      "AIDC",
      "SYNASC"
    ],
    "activities": {
      "Theory": "computational theory, symbolic methods, formal models, logic, automated reasoning, and algorithms",
      "Experiment": "AI/ML experiments, scientific computing, distributed computing, high-performance computing, and reproducible project work",
      "Design": "robust intelligent systems, cloud platforms, distributed/parallel algorithms, software systems, and student research prototypes"
    },
    "connections": [
      "Connects AI Center with Distributed Harbor through Artificial Intelligence and Distributed Computing.",
      "Connects Theory Quarter through symbolic/numeric algorithms, formal methods, logic, and computational theory.",
      "Connects the global research ecosystem through SYNASC and local department research activities."
    ],
    "problems": [
      "Local research challenge: connect formal/theoretical work with applied AI systems that can be tested and deployed.",
      "Education challenge: help students move from algorithms and formal models to cloud-based AI and distributed systems.",
      "Community challenge: connect UVT, Romanian research communities, and international computing venues."
    ],
    "people": [
      "Department of Computer Science teaching and research staff",
      "UVT students and thesis supervisors",
      "SYNASC organizers, reviewers, and contributors"
    ],
    "venues": [
      "SYNASC",
      "UVT Faculty of Mathematics and Computer Science events",
      "Department seminars",
      "Student research presentations"
    ]
  },
  "software": {
    "title": "Software Engineering Zone",
    "subtitle": "The district where ideas become maintainable, tested, usable, and evolving software systems.",
    "tags": [
      "design",
      "testing",
      "maintenance",
      "deployment"
    ],
    "activities": {
      "Theory": "requirements models, software architecture, program analysis, type systems, formal methods, and process models",
      "Experiment": "testing, debugging studies, empirical software engineering, usability studies, and controlled comparisons of development practices",
      "Design": "applications, APIs, DevOps pipelines, architectures, documentation, CI/CD, monitoring, and maintainable codebases"
    },
    "connections": [
      "AI prototypes become useful products only when they are engineered, tested, monitored, and maintained.",
      "Security must be included throughout requirements, design, implementation, testing, and deployment.",
      "HCI connects software design to human needs, accessibility, and user experience."
    ],
    "problems": [
      "Technical debt: short-term decisions can make systems difficult to change later.",
      "Reliability: modern software depends on many libraries, services, and deployment environments.",
      "AI engineering: learned models require monitoring, data drift detection, and evaluation after deployment."
    ],
    "people": [
      "Margaret Hamilton",
      "Fred Brooks",
      "David Parnas",
      "Barry Boehm",
      "Barbara Liskov",
      "Mary Shaw",
      "David Garlan"
    ],
    "venues": [
      "ICSE",
      "FSE",
      "ASE",
      "IEEE Transactions on Software Engineering",
      "Empirical Software Engineering"
    ]
  },
  "graphics": {
    "title": "Graphics Studio",
    "subtitle": "The district of rendering, animation, geometry, simulation, visualization, and immersive media.",
    "tags": [
      "rendering",
      "simulation",
      "visualization",
      "3D"
    ],
    "activities": {
      "Theory": "computational geometry, light transport, numerical simulation, perception, sampling, and color models",
      "Experiment": "rendering benchmarks, user perception studies, simulation comparisons, and visual quality evaluation",
      "Design": "games, animation, visualization tools, virtual/augmented reality, CAD systems, and scientific visualization"
    },
    "connections": [
      "Connects to HCI through visual interfaces and interactive experience.",
      "Connects to computer vision through cameras, geometry, images, and 3D representation.",
      "Connects to data science through visualization and exploratory analysis."
    ],
    "problems": [
      "Realism vs performance: high-quality rendering can be computationally expensive.",
      "Perceptual accuracy: visualizations can reveal patterns but can also mislead users.",
      "Simulation fidelity: realistic animation requires efficient and accurate physical models."
    ],
    "people": [
      "Ivan Sutherland",
      "Ed Catmull",
      "Jim Blinn",
      "Turner Whitted",
      "Pat Hanrahan",
      "Donald Greenberg"
    ],
    "venues": [
      "SIGGRAPH",
      "ACM Transactions on Graphics",
      "Eurographics",
      "IEEE VIS",
      "IEEE TVCG"
    ]
  },
  "hci": {
    "title": "HCI Plaza",
    "subtitle": "The district of people, interfaces, usability, accessibility, interaction, and socio-technical systems.",
    "tags": [
      "users",
      "interaction",
      "usability",
      "design"
    ],
    "activities": {
      "Theory": "cognitive models, interaction theory, design principles, accessibility, social computing, and human-centered AI",
      "Experiment": "user studies, usability testing, A/B testing, accessibility evaluation, ethnographic observation, and participatory design",
      "Design": "interfaces, prototypes, dashboards, mobile apps, visualizations, interactive AI systems, and assistive technologies"
    },
    "connections": [
      "Software engineering builds systems; HCI studies whether people can use and trust them.",
      "Ethics uses HCI methods to understand real social impact and user agency.",
      "AI needs HCI for explanations, feedback, control, trust calibration, and collaboration."
    ],
    "problems": [
      "Usability: powerful systems can fail if people cannot understand them.",
      "Accessibility: interfaces must support diverse users, abilities, languages, and contexts.",
      "Trust calibration: users should neither blindly trust nor completely ignore automated systems."
    ],
    "people": [
      "Douglas Engelbart",
      "Don Norman",
      "Ben Shneiderman",
      "Jakob Nielsen",
      "Stuart Card",
      "Paul Dourish"
    ],
    "venues": [
      "CHI",
      "UIST",
      "CSCW",
      "DIS",
      "ACM Transactions on Computer-Human Interaction"
    ]
  },
  "security": {
    "title": "Cybersecurity Gate",
    "subtitle": "The city gate: protecting systems, data, infrastructure, and users against adversaries and mistakes.",
    "tags": [
      "security",
      "privacy",
      "adversaries",
      "trust"
    ],
    "activities": {
      "Theory": "cryptography, threat models, protocols, access control, privacy definitions, and formal security proofs",
      "Experiment": "penetration testing, malware analysis, red teaming, vulnerability measurement, attack simulations, and usable-security studies",
      "Design": "secure authentication, intrusion detection, secure software lifecycles, privacy-preserving systems, and incident response processes"
    },
    "connections": [
      "Depends on theory for cryptography and on software engineering for secure implementation.",
      "Uses machine learning for anomaly detection, but ML systems can also be attacked.",
      "Connects strongly to operating systems, networks, databases, law, ethics, and human behavior."
    ],
    "problems": [
      "Adversarial ML: small changes or malicious inputs can trick a model.",
      "Supply-chain security: software often depends on many packages and services outside one team’s control.",
      "Usable security: strong mechanisms fail if people cannot use them correctly."
    ],
    "people": [
      "Whitfield Diffie",
      "Martin Hellman",
      "Ron Rivest",
      "Adi Shamir",
      "Len Adleman",
      "Shafi Goldwasser",
      "Ross Anderson"
    ],
    "venues": [
      "IEEE Symposium on Security and Privacy",
      "USENIX Security",
      "ACM CCS",
      "NDSS",
      "CRYPTO",
      "EUROCRYPT"
    ]
  },
  "researchpark": {
    "title": "Research Park",
    "subtitle": "A shared space for the research cycle: asking questions, building models, testing claims, and communicating results.",
    "tags": [
      "research process",
      "methods",
      "community"
    ],
    "activities": {
      "Theory": "define concepts, build models, formulate hypotheses, prove properties, and identify limits",
      "Experiment": "implement prototypes, compare against baselines, measure behavior, report limitations, and support reproducibility",
      "Design": "create systems, datasets, protocols, interfaces, educational materials, and tools that embody research ideas"
    },
    "connections": [
      "Receives questions from every district and turns them into research problems.",
      "Connects people, venues, datasets, benchmarks, methods, and open problems.",
      "Links global CS research with the local UVT/SYNASC ecosystem."
    ],
    "problems": [
      "Reproducibility: can another researcher obtain the same result under clearly described conditions?",
      "Evaluation: does a benchmark measure the real ability or only a narrow test?",
      "Transfer: can a method that works in the lab work under realistic constraints?"
    ],
    "people": [
      "Peter J. Denning",
      "Donald Knuth",
      "Barbara Liskov",
      "Leslie Lamport",
      "UVT researchers and student research groups"
    ],
    "venues": [
      "Communications of the ACM",
      "Journal of the ACM",
      "ACM Computing Surveys",
      "SYNASC",
      "Department seminars"
    ]
  },
  "problempark": {
    "title": "Open Problems Park",
    "subtitle": "A shared space for problems that cross multiple districts and cannot be solved by one area alone.",
    "tags": [
      "open questions",
      "interdisciplinary",
      "future work"
    ],
    "activities": {
      "Theory": "clarify definitions, identify trade-offs, prove limits, and formalize success criteria",
      "Experiment": "test proposed solutions, compare systems, identify failure cases, and evaluate robustness",
      "Design": "build safer, more usable, more scalable, and more trustworthy systems"
    },
    "connections": [
      "Explainability connects AI, HCI, software engineering, and ethics.",
      "Robustness connects machine learning, cybersecurity, theory, and systems.",
      "Scalability connects AI, databases, cloud computing, operating systems, and energy-aware computing."
    ],
    "problems": [
      "Trustworthy AI: systems should be accurate, explainable, robust, fair, and controllable.",
      "Reliable infrastructure: cloud and distributed systems should tolerate failures without hiding serious errors.",
      "Sustainable computing: high-performance systems should balance accuracy, cost, latency, and energy use."
    ],
    "people": [
      "Researchers across AI, HCI, software engineering, cybersecurity, systems, theory, and ethics"
    ],
    "venues": [
      "FAccT",
      "CHI",
      "NeurIPS",
      "ICML",
      "IEEE S&P",
      "ICSE",
      "SOSP",
      "SYNASC"
    ]
  },
  "people": {
    "title": "People Monument",
    "subtitle": "Important people are landmarks because their ideas shaped the structure of the discipline.",
    "tags": [
      "global people",
      "local people",
      "history"
    ],
    "activities": {
      "Theory": "figures such as Turing, Church, Cook, Karp, Knuth, Dijkstra, and Valiant shaped formal foundations and algorithms",
      "Experiment": "researchers in systems, HCI, AI, data, and security developed empirical traditions, benchmarks, and evaluation methods",
      "Design": "engineers and researchers such as Hamilton, Liskov, Brooks, Sutherland, Ritchie, and Thompson influenced the artifacts and practices of computing"
    },
    "connections": [
      "People often connect areas: Turing links theory, AI, and computation; Lamport links distributed systems and formal reasoning.",
      "Modern AI connects researchers from statistics, neuroscience-inspired learning, data science, NLP, vision, and ethics.",
      "Local people can be added from UVT course pages, department pages, project teams, or thesis supervisors."
    ],
    "problems": [
      "Attribution: many breakthroughs are collective, so the monument should not make CS look like it was built by only a few individuals.",
      "Diversity: a good map should include people from different areas, eras, institutions, and communities."
    ],
    "people": [
      "Alan Turing",
      "Ada Lovelace",
      "Donald Knuth",
      "Edsger Dijkstra",
      "Barbara Liskov",
      "Leslie Lamport",
      "Margaret Hamilton",
      "Geoffrey Hinton",
      "Fei-Fei Li"
    ],
    "venues": [
      "ACM A.M. Turing Award",
      "IEEE Computer Society awards",
      "ACM Fellows programme",
      "AAAI Fellows programme",
      "university seminars and invited lectures"
    ]
  },
  "activities": {
    "title": "Activity Lab",
    "subtitle": "Every district is described through Denning’s three major research activities: theory, experimentation, and design.",
    "tags": [
      "theory",
      "experiment",
      "design"
    ],
    "activities": {
      "Theory": "models, proofs, definitions, algorithms, abstractions, limits, and formal explanations",
      "Experiment": "measurement, implementation, simulation, benchmarking, evaluation, comparison, and reproducibility",
      "Design": "systems, tools, interfaces, architectures, languages, protocols, datasets, and processes"
    },
    "connections": [
      "Theory gives principles and limits.",
      "Experiment checks whether models and systems behave as expected.",
      "Design turns knowledge into artifacts that people and institutions can use."
    ],
    "problems": [
      "Balance: some CS maps overemphasize theory or tools; this map keeps all three activities visible.",
      "Evidence: design decisions should be tested rather than treated as automatically correct."
    ],
    "people": [
      "Peter J. Denning",
      "David Parnas",
      "Donald Knuth",
      "Barbara Liskov",
      "Margaret Hamilton"
    ],
    "venues": [
      "Communications of the ACM",
      "Computer",
      "Journal of the ACM",
      "ACM Computing Surveys",
      "Empirical Software Engineering"
    ]
  },
  "venues": {
    "title": "Conference Hall",
    "subtitle": "Venues show where the global and local research conversations happen.",
    "tags": [
      "journals",
      "conferences",
      "communities"
    ],
    "activities": {
      "Theory": "papers are reviewed, compared, criticized, extended, and archived in conferences and journals",
      "Experiment": "venues encourage shared benchmarks, reproducibility expectations, artifacts, and empirical comparison",
      "Design": "research communities shape tools, standards, systems, curricula, and professional practice"
    },
    "connections": [
      "Area-specific venues help maintain depth within districts.",
      "Interdisciplinary venues connect AI, HCI, ethics, systems, software, and data.",
      "SYNASC gives the local map a bridge to international research in symbolic/numeric algorithms, AI, theory, and distributed computing."
    ],
    "problems": [
      "Publication pressure: fast-moving fields can reward novelty over careful replication.",
      "Community boundaries: important problems often fall between venues and require interdisciplinary review."
    ],
    "people": [
      "Program committee members",
      "Journal editors",
      "Area chairs",
      "Conference reviewers",
      "research community organizers"
    ],
    "venues": [
      "AAAI",
      "IJCAI",
      "NeurIPS",
      "ICML",
      "ACL",
      "CVPR",
      "ICSE",
      "SIGMOD",
      "CHI",
      "SYNASC",
      "JACM",
      "CACM"
    ]
  },
  "problems": {
    "title": "Open Problem Quest Board",
    "subtitle": "Open problems are shown as quests because they invite future research and connect many districts.",
    "tags": [
      "open problems",
      "intuition",
      "examples"
    ],
    "activities": {
      "Theory": "define the problem clearly, identify trade-offs, and prove what is possible or impossible",
      "Experiment": "build tests, benchmarks, simulations, and field studies to reveal failures and progress",
      "Design": "create new systems, workflows, interfaces, and policies that improve real outcomes"
    },
    "connections": [
      "Explainable AI links AI, HCI, ethics, and software engineering.",
      "Adversarial robustness links machine learning, cybersecurity, theory, and systems.",
      "Scalability and sustainability link cloud computing, operating systems, databases, AI, and data science."
    ],
    "problems": [
      "Explainable AI: a doctor needs an understandable reason for a prediction, not only a probability.",
      "Robustness: a small perturbation, distribution shift, or malicious input can make a system fail.",
      "Fairness: a model may work well on average but poorly for a subgroup.",
      "Scalability: an algorithm that works in class may fail at internet scale.",
      "Sustainability: computation has energy, hardware, and environmental costs."
    ],
    "people": [
      "Researchers in AI, HCI, security, software engineering, theory, data science, and distributed systems"
    ],
    "venues": [
      "FAccT",
      "CHI",
      "NeurIPS",
      "ICML",
      "IEEE S&P",
      "ICSE",
      "SOSP",
      "SYNASC"
    ]
  }
};

const connections = {
  "city-ring": {
    "title": "City Ring Road",
    "body": "The outer ring shows that Computer Science is an interconnected discipline. No district is isolated; each area exchanges ideas, tools, methods, and problems with the others."
  },
  "ai-ml": {
    "title": "Highway: AI ↔ Machine Learning",
    "body": "Machine learning is one of the main engines of modern AI. AI supplies goals such as perception, reasoning, language, and action; ML supplies data-driven methods for prediction, adaptation, and representation learning."
  },
  "ai-theory": {
    "title": "Road: AI ↔ Theory",
    "body": "AI depends on algorithms, logic, probability, optimization, complexity, and formal models. Theory helps define what can be computed, learned, explained, or verified."
  },
  "ai-data": {
    "title": "Highway: AI ↔ Data Science",
    "body": "AI systems need data, and data science supplies collection, cleaning, statistical interpretation, visualization, and evidence about model behavior."
  },
  "ai-se": {
    "title": "Road: AI ↔ Software Engineering",
    "body": "AI becomes useful only when integrated into reliable software systems that can be tested, deployed, monitored, updated, and maintained."
  },
  "ai-cloud": {
    "title": "Highway: AI ↔ Cloud & Distributed Systems",
    "body": "Modern AI often needs distributed storage, GPUs, parallel computation, model serving, monitoring, and cloud platforms. Infrastructure shapes which models can be built and deployed."
  },
  "ai-ethics": {
    "title": "Bridge: AI ↔ Ethics & Society",
    "body": "AI decisions affect people and institutions. This bridge covers fairness, transparency, accountability, privacy, governance, and human oversight."
  },
  "ai-hci": {
    "title": "Road: AI ↔ HCI",
    "body": "AI systems need interfaces, explanations, feedback loops, and human control. HCI studies how people understand, trust, correct, and collaborate with intelligent systems."
  },
  "ai-robotics": {
    "title": "Road: AI ↔ Robotics",
    "body": "Robotics gives AI a body. Planning, perception, learning, and control come together when an intelligent system must act in the physical world."
  },
  "ai-nlp": {
    "title": "Road: AI ↔ NLP",
    "body": "Language is one of the most visible forms of intelligence. NLP connects AI to text, speech, dialogue, translation, retrieval, and knowledge work."
  },
  "ai-vision": {
    "title": "Road: AI ↔ Computer Vision",
    "body": "Vision gives AI visual perception. It connects image analysis, recognition, scene understanding, and real-world decision-making."
  },
  "ml-security": {
    "title": "Road: Machine Learning ↔ Cybersecurity",
    "body": "ML can detect attacks and anomalies, but ML models can also be attacked through adversarial examples, data poisoning, model extraction, and prompt or input manipulation."
  },
  "data-cloud": {
    "title": "Road: Data Science ↔ Cloud",
    "body": "Data science often depends on scalable storage, distributed processing, workflow orchestration, and cloud services for large datasets."
  },
  "data-db": {
    "title": "Road: Data Science ↔ Databases",
    "body": "Data science depends on structured storage, query systems, indexing, provenance, transactions, and reliable access to information."
  },
  "theory-security": {
    "title": "Road: Theory ↔ Cybersecurity",
    "body": "Cryptography, protocol design, privacy definitions, and formal verification are theory-heavy foundations of cybersecurity."
  },
  "se-hci": {
    "title": "Road: Software Engineering ↔ HCI",
    "body": "Software engineering builds systems, while HCI studies how people actually use them. Good software needs both architecture and usability."
  },
  "se-db": {
    "title": "Road: Software Engineering ↔ Databases",
    "body": "Most real software systems store and retrieve persistent data. Database design strongly affects correctness, speed, reliability, and maintainability."
  },
  "robotics-vision": {
    "title": "Road: Robotics ↔ Computer Vision",
    "body": "Robots need visual perception to understand their environment, identify objects, estimate motion, avoid obstacles, and act safely."
  },
  "nlp-ethics": {
    "title": "Road: NLP ↔ Ethics",
    "body": "Language technologies can produce misinformation, stereotypes, privacy leaks, or harmful content, making ethics central to NLP design and evaluation."
  },
  "vision-ml": {
    "title": "Road: Computer Vision ↔ Machine Learning",
    "body": "Modern vision relies heavily on machine learning for recognition, segmentation, tracking, representation learning, and visual understanding."
  },
  "graphics-hci": {
    "title": "Road: Graphics ↔ HCI",
    "body": "Graphics shapes what users see; HCI studies whether those visual interfaces are understandable, accessible, and useful."
  },
  "graphics-vision": {
    "title": "Road: Graphics ↔ Computer Vision",
    "body": "Graphics creates images from models, while vision infers models from images. The two fields share geometry, cameras, light, and representation."
  },
  "systems-security": {
    "title": "Road: Operating Systems ↔ Cybersecurity",
    "body": "Operating systems enforce isolation, permissions, memory protection, process control, and auditing, which are essential for security."
  },
  "theory-quantum": {
    "title": "Road: Theory ↔ Quantum Computing",
    "body": "Quantum computing is deeply connected to algorithms, complexity, mathematical models, information theory, and the limits of computation."
  },
  "quantum-security": {
    "title": "Road: Quantum Computing ↔ Cybersecurity",
    "body": "Quantum algorithms threaten some classical cryptography, while post-quantum cryptography designs systems intended to resist quantum attacks."
  },
  "uvt-global": {
    "title": "Local Road: UVT ↔ Global CS",
    "body": "The UVT local hub connects the assignment to local study programmes, research events, and areas such as AI, distributed computing, theory, and software systems."
  },
  "uvt-synasc": {
    "title": "Local Road: UVT ↔ SYNASC / Distributed Computing",
    "body": "The local hub links to scientific computing, symbolic and numeric algorithms, AI, distributed computing, formal methods, logic, and theory-oriented research communities."
  },
  "uvt-theory": {
    "title": "Local Road: UVT ↔ Theory",
    "body": "The local dimension connects to formal models, symbolic methods, automated reasoning, algorithms, logic, and computational foundations."
  }
};

function list(items) {
  if (!items || !items.length) return "<p class='muted'>—</p>";
  return `<ul>${items.map(item => `<li>${item}</li>`).join("")}</ul>`;
}

function sectionBlock(title, content, options = {}) {
  const hasArrayContent = Array.isArray(content) && content.length > 0;
  const hasObjectContent = content && !Array.isArray(content) && typeof content === "object" && Object.keys(content).length > 0;

  if (!hasArrayContent && !hasObjectContent) return "";

  if (hasObjectContent) {
    return `
      <h3>${title}</h3>
      <ul>
        ${Object.entries(content).map(([label, text]) => `<li><strong>${label}:</strong> ${text}</li>`).join("")}
      </ul>
    `;
  }

  if (options.problemCard) {
    return `
      <h3>${title}</h3>
      <div class="problem-card">
        ${list(content)}
      </div>
    `;
  }

  return `
    <h3>${title}</h3>
    ${list(content)}
  `;
}

function renderArea(key) {
  const area = areas[key];
  if (!area) return;
  clearActive();
  document.querySelector(`[data-area="${key}"]`)?.classList.add("active");

  panel.innerHTML = `
    <p class="eyebrow">Selected district</p>
    <h2>${area.title}</h2>
    <p>${area.subtitle}</p>
    <div class="tags">${area.tags.map(tag => `<span class="tag">${tag}</span>`).join("")}</div>

    ${sectionBlock("Main activities", area.activities)}
    ${sectionBlock("Relations / connections", area.connections)}
    ${sectionBlock("Important and open problems", area.problems, { problemCard: true })}
    ${sectionBlock("Important people", area.people)}
    ${sectionBlock("Important venues", area.venues)}
  `;
  openDrawer();
}

function renderConnection(key) {
  const connection = connections[key];
  if (!connection) return;
  clearActive();
  document.querySelector(`[data-connection="${key}"]`)?.classList.add("active");
  panel.innerHTML = `
    <p class="eyebrow">Selected connection</p>
    <h2>${connection.title}</h2>
    <p>${connection.body}</p>
  `;
  openDrawer();
}


cityWrap?.addEventListener("click", event => {
  const feature = event.target.closest?.("[data-area], [data-connection]");
  if (!feature) return;

  event.stopPropagation();

  if (feature.dataset.area) {
    renderArea(feature.dataset.area);
    return;
  }

  if (feature.dataset.connection) {
    renderConnection(feature.dataset.connection);
  }
}, true);

function clearActive() {
  document.querySelectorAll(".active").forEach(el => el.classList.remove("active"));
}

document.querySelectorAll("[data-area]").forEach(el => {
  el.addEventListener("click", () => renderArea(el.dataset.area));
});

document.querySelectorAll("[data-connection]").forEach(el => {
  el.addEventListener("click", () => renderConnection(el.dataset.connection));
});

resetBtn.addEventListener("click", () => {
  clearActive();
  closeDrawer();
  resetMapTransform();
  mapIsActive = false;
  viewport?.classList.remove("map-active", "dragging");
  mapCard?.classList.remove("map-active");
  panel.innerHTML = `
    <p class="eyebrow">Selected area</p>
    <h2>Welcome to Computer Science through AI as a city</h2>
    <p>This interactive map presents Computer Science as a city. Each district is a CS area, roads show dependency and influence, bridges show interdisciplinary connections, and landmarks show people, venues, activities, and open problems.</p>
  `;
});
