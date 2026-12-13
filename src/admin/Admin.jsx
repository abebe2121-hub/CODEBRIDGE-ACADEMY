
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./Admin.css";

function Admin() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [phases, setPhases] = useState([]);
  const [courses, setCourses] = useState([]);
  const [modules, setModules] = useState([]);
  const [lessons, setLessons] = useState([]);

  const [activeTab, setActiveTab] = useState("dashboard");

  const [loadingCourses, setLoadingCourses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingModule, setSavingModule] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingModuleId, setEditingModuleId] = useState(null);
  const [editingLessonId, setEditingLessonId] = useState(null);

  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const [expandedModuleId, setExpandedModuleId] = useState(null);

  const emptyForm = {
    phase_id: "",
    title: "",
    description: "",
    thumbnail_url: "",
    position: 1,
  };

  const emptyModuleForm = {
    course_id: "",
    title: "",
    description: "",
    position: 1,
  };

  const emptyLessonForm = {
    module_id: "",
    title: "",
    description: "",
    video_url: "",
    duration_seconds: "",
    position: 1,
  };

  const [form, setForm] = useState(emptyForm);
  const [moduleForm, setModuleForm] = useState(emptyModuleForm);
  const [lessonForm, setLessonForm] = useState(emptyLessonForm);

  // AUTHENTICATION

  async function checkAdmin(user) {
    if (!user) {
      setAuthorized(false);
      setChecking(false);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (error || data?.role !== "admin") {
      setAuthorized(false);
      setError(
        "Your account does not have administrator permission."
      );
    } else {
      setAuthorized(true);
      setError("");

      await Promise.all([
        fetchPhases(),
        fetchCourses(),
        fetchModules(),
        fetchLessons(),
      ]);
    }

    setChecking(false);
  }

  // FETCH PHASES

  async function fetchPhases() {
    const { data, error } = await supabase
      .from("phases")
      .select("*")
      .order("phase_number");

    if (error) {
      setError(error.message);
    } else {
      setPhases(data || []);
    }
  }

  // FETCH COURSES

  async function fetchCourses() {
    setLoadingCourses(true);

    const { data, error } = await supabase
      .from("courses")
      .select(`
        *,
        phases (
          phase_number,
          title
        )
      `)
      .order("position", { ascending: true });

    if (error) {
      setError(error.message);
    } else {
      setCourses(data || []);
    }

    setLoadingCourses(false);
  }

  // FETCH MODULES

  async function fetchModules() {
    const { data, error } = await supabase
      .from("modules")
      .select("*")
      .order("position", { ascending: true });

    if (error) {
      setError(error.message);
    } else {
      setModules(data || []);
    }
  }

  // FETCH LESSONS

  async function fetchLessons() {
    const { data, error } = await supabase
      .from("lessons")
      .select("*")
      .order("position", { ascending: true });

    if (error) {
      setError(error.message);
    } else {
      setLessons(data || []);
    }
  }

  // INITIALIZE AUTHENTICATION

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data } = await supabase.auth.getSession();

      if (mounted) {
        setSession(data.session);
        await checkAdmin(data.session?.user);
      }
    }

    initialize();

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, newSession) => {
        setSession(newSession);
        setChecking(true);

        setTimeout(() => {
          if (mounted) {
            checkAdmin(newSession?.user);
          }
        }, 0);
      });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // LOGIN

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
    }
  }

  // LOGOUT

  async function handleLogout() {
    await supabase.auth.signOut();
    setAuthorized(false);
    setSession(null);
  }

  // COURSE MANAGEMENT

  function handleFormChange(e) {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  async function handleSaveCourse(e) {
    e.preventDefault();
    setError("");

    if (!form.phase_id || !form.title.trim()) {
      setError("Please select a phase and enter a course title.");
      return;
    }

    setSaving(true);

    const courseData = {
      phase_id: Number(form.phase_id),
      title: form.title.trim(),
      description: form.description.trim() || null,
      thumbnail_url: form.thumbnail_url.trim() || null,
      position: Number(form.position) || 1,
    };

    let result;

    if (editingId !== null) {
      result = await supabase
        .from("courses")
        .update(courseData)
        .eq("id", editingId);
    } else {
      result = await supabase
        .from("courses")
        .insert(courseData);
    }

    if (result.error) {
      setError(result.error.message);
    } else {
      resetForm();
      await fetchCourses();
    }

    setSaving(false);
  }

  function handleEditCourse(course) {
    setEditingId(course.id);

    setForm({
      phase_id: String(course.phase_id),
      title: course.title || "",
      description: course.description || "",
      thumbnail_url: course.thumbnail_url || "",
      position: course.position || 1,
    });

    setActiveTab("courses");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeleteCourse(course) {
    const confirmed = window.confirm(
      `Delete "${course.title}"? Related modules and lessons may prevent deletion.`
    );

    if (!confirmed) return;

    setError("");

    const { error } = await supabase
      .from("courses")
      .delete()
      .eq("id", course.id);

    if (error) {
      setError(error.message);
    } else {
      await fetchCourses();
      await fetchModules();
      await fetchLessons();
    }
  }

  async function handlePublishToggle(course) {
    setError("");

    const { error } = await supabase
      .from("courses")
      .update({ is_published: !course.is_published })
      .eq("id", course.id);

    if (error) {
      setError(error.message);
    } else {
      await fetchCourses();
    }
  }

  // MODULE MANAGEMENT

  function handleModuleFormChange(e) {
    const { name, value } = e.target;

    setModuleForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetModuleForm() {
    setModuleForm(emptyModuleForm);
    setEditingModuleId(null);
  }

  function toggleCourseModules(courseId) {
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
      resetModuleForm();
      setExpandedModuleId(null);
      resetLessonForm();
    } else {
      setExpandedCourseId(courseId);
      resetModuleForm();
      resetLessonForm();

      setModuleForm({
        ...emptyModuleForm,
        course_id: String(courseId),
      });
    }
  }

  async function handleSaveModule(e) {
    e.preventDefault();
    setError("");

    if (!moduleForm.course_id || !moduleForm.title.trim()) {
      setError("Please enter a module title.");
      return;
    }

    setSavingModule(true);

    const moduleData = {
      course_id: Number(moduleForm.course_id),
      title: moduleForm.title.trim(),
      description: moduleForm.description.trim() || null,
      position: Number(moduleForm.position) || 1,
    };

    let result;

    if (editingModuleId !== null) {
      result = await supabase
        .from("modules")
        .update(moduleData)
        .eq("id", editingModuleId);
    } else {
      result = await supabase
        .from("modules")
        .insert(moduleData);
    }

    if (result.error) {
      setError(result.error.message);
    } else {
      resetModuleForm();

      setModuleForm({
        ...emptyModuleForm,
        course_id: String(moduleData.course_id),
      });

      await fetchModules();
    }

    setSavingModule(false);
  }

  function handleEditModule(module) {
    setEditingModuleId(module.id);
    setExpandedCourseId(module.course_id);

    setModuleForm({
      course_id: String(module.course_id),
      title: module.title || "",
      description: module.description || "",
      position: module.position || 1,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeleteModule(module) {
    const confirmed = window.confirm(
      `Delete module "${module.title}"? Existing lessons may prevent deletion.`
    );

    if (!confirmed) return;

    setError("");

    const { error } = await supabase
      .from("modules")
      .delete()
      .eq("id", module.id);

    if (error) {
      setError(error.message);
    } else {
      if (editingModuleId === module.id) {
        resetModuleForm();
      }

      await fetchModules();
      await fetchLessons();
    }
  }

  async function handleModulePublishToggle(module) {
    setError("");

    const { error } = await supabase
      .from("modules")
      .update({
        is_published: !module.is_published,
      })
      .eq("id", module.id);

    if (error) {
      setError(error.message);
    } else {
      await fetchModules();
    }
  }

  // LESSON MANAGEMENT

  function handleLessonFormChange(e) {
    const { name, value } = e.target;

    setLessonForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetLessonForm() {
    setLessonForm(emptyLessonForm);
    setEditingLessonId(null);
  }

  function toggleModuleLessons(module) {
    if (expandedModuleId === module.id) {
      setExpandedModuleId(null);
      resetLessonForm();
    } else {
      setExpandedModuleId(module.id);
      resetLessonForm();

      setLessonForm({
        ...emptyLessonForm,
        module_id: String(module.id),
      });
    }
  }

  async function handleSaveLesson(e) {
    e.preventDefault();
    setError("");

    if (!lessonForm.module_id || !lessonForm.title.trim()) {
      setError("Please enter a lesson title.");
      return;
    }

    const duration = lessonForm.duration_seconds.trim();

    if (
      duration !== "" &&
      (!Number.isInteger(Number(duration)) || Number(duration) < 0)
    ) {
      setError("Lesson duration must be a valid non-negative number of seconds.");
      return;
    }

    setSavingLesson(true);

    const lessonData = {
      module_id: Number(lessonForm.module_id),
      title: lessonForm.title.trim(),
      description: lessonForm.description.trim() || null,
      video_url: lessonForm.video_url.trim() || null,
      duration_seconds: duration === "" ? null : Number(duration),
      position: Number(lessonForm.position) || 1,
    };

    let result;

    if (editingLessonId !== null) {
      result = await supabase
        .from("lessons")
        .update(lessonData)
        .eq("id", editingLessonId);
    } else {
      result = await supabase
        .from("lessons")
        .insert(lessonData);
    }

    if (result.error) {
      setError(result.error.message);
    } else {
      resetLessonForm();

      setLessonForm({
        ...emptyLessonForm,
        module_id: String(lessonData.module_id),
      });

      await fetchLessons();
    }

    setSavingLesson(false);
  }

  function handleEditLesson(lesson) {
    setEditingLessonId(lesson.id);
    setExpandedModuleId(lesson.module_id);

    const parentModule = modules.find(
      (module) => Number(module.id) === Number(lesson.module_id)
    );

    if (parentModule) {
      setExpandedCourseId(parentModule.course_id);
    }

    setLessonForm({
      module_id: String(lesson.module_id),
      title: lesson.title || "",
      description: lesson.description || "",
      video_url: lesson.video_url || "",
      duration_seconds:
        lesson.duration_seconds == null
          ? ""
          : String(lesson.duration_seconds),
      position: lesson.position || 1,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeleteLesson(lesson) {
    const confirmed = window.confirm(
      `Delete lesson "${lesson.title}"?`
    );

    if (!confirmed) return;

    setError("");

    const { error } = await supabase
      .from("lessons")
      .delete()
      .eq("id", lesson.id);

    if (error) {
      setError(error.message);
    } else {
      if (editingLessonId === lesson.id) {
        resetLessonForm();
      }

      await fetchLessons();
    }
  }

  async function handleLessonPublishToggle(lesson) {
    setError("");

    const { error } = await supabase
      .from("lessons")
      .update({
        is_published: !lesson.is_published,
      })
      .eq("id", lesson.id);

    if (error) {
      setError(error.message);
    } else {
      await fetchLessons();
    }
  }

  // LOADING

  if (checking) {
    return (
      <div className="admin-loading">
        Checking administrator access...
      </div>
    );
  }

  // LOGIN PAGE

  if (!session || !authorized) {
    return (
      <div className="admin-login-page">
        <form
          className="admin-login-card"
          onSubmit={handleLogin}
        >
          <div className="admin-logo">
            CODEBRIDGE ACADEMY
          </div>

          <h1>Administrator Login</h1>

          <p>
            Sign in to manage your learning platform.
          </p>

          <label>Email Address</label>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            required
          />

          <label>Password</label>

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
          />

          {error && (
            <div className="admin-error">
              {error}
            </div>
          )}

          <button type="submit">
            Sign In
          </button>

          <a href="/">Return to Homepage</a>
        </form>
      </div>
    );
  }

  // ADMIN DASHBOARD

  return (
    <div className="admin-layout">

      <aside className="admin-sidebar">

        <div className="admin-logo">
          CODEBRIDGE
        </div>

        <p className="sidebar-subtitle">
          ACADEMY ADMIN
        </p>

        <nav>
          <button
            className={activeTab === "dashboard" ? "active" : ""}
            onClick={() => setActiveTab("dashboard")}
          >
            Dashboard
          </button>

          <button
            className={activeTab === "phases" ? "active" : ""}
            onClick={() => setActiveTab("phases")}
          >
            Learning Phases
          </button>

          <button
            className={activeTab === "courses" ? "active" : ""}
            onClick={() => {
              setActiveTab("courses");
              fetchCourses();
              fetchModules();
              fetchLessons();
            }}
          >
            Courses, Modules & Lessons
          </button>

          <button
            className={activeTab === "students" ? "active" : ""}
            onClick={() => setActiveTab("students")}
          >
            Students
          </button>
        </nav>

        <button
          className="logout-button"
          onClick={handleLogout}
        >
          Sign Out
        </button>

      </aside>

      <main className="admin-main">

        <header className="admin-topbar">
          <div>
            <h2>Administrator Dashboard</h2>
            <p>Manage your learning platform.</p>
          </div>

          <span className="admin-badge">
            Administrator
          </span>
        </header>

        {error && (
          <div className="admin-error">
            {error}

            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {/* DASHBOARD */}

        {activeTab === "dashboard" && (
          <>
            <h1>Welcome to CODEBRIDGE ACADEMY</h1>

            <p className="admin-description">
              Here is an overview of your learning platform.
            </p>

            <div className="admin-stat-grid">

              <div className="admin-stat">
                <span>Learning Phases</span>
                <strong>{phases.length}</strong>
              </div>

              <div className="admin-stat">
                <span>Total Courses</span>
                <strong>{courses.length}</strong>
              </div>

              <div className="admin-stat">
                <span>Published Courses</span>
                <strong>
                  {courses.filter((c) => c.is_published).length}
                </strong>
              </div>

              <div className="admin-stat">
                <span>Total Modules</span>
                <strong>{modules.length}</strong>
              </div>

              <div className="admin-stat">
                <span>Total Lessons</span>
                <strong>{lessons.length}</strong>
              </div>

            </div>

            <section className="admin-panel">
              <h2>Learning Phases</h2>

              {phases.map((phase) => (
                <div
                  className="admin-phase-row"
                  key={phase.id}
                >
                  <div>
                    <strong>
                      Phase {phase.phase_number}: {phase.title}
                    </strong>
                    <p>{phase.description}</p>
                  </div>

                  <span>
                    {phase.is_published ? "Published" : "Draft"}
                  </span>
                </div>
              ))}
            </section>
          </>
        )}

        {/* PHASES */}

        {activeTab === "phases" && (
          <section className="admin-panel">
            <h1>Learning Phases</h1>
            <p>Manage your learning phases.</p>

            {phases.map((phase) => (
              <div
                className="admin-phase-row"
                key={phase.id}
              >
                <div>
                  <strong>
                    Phase {phase.phase_number}: {phase.title}
                  </strong>
                  <p>{phase.description}</p>
                </div>

                <span>
                  {phase.is_published ? "Published" : "Draft"}
                </span>
              </div>
            ))}
          </section>
        )}

        {/* COURSES, MODULES AND LESSONS */}

        {activeTab === "courses" && (
          <section className="admin-panel">

            <h1>Course Management</h1>

            <p>
              Manage courses, modules and lessons in one place.
            </p>

            {/* COURSE FORM */}

            <form
              className="course-form"
              onSubmit={handleSaveCourse}
            >
              <h2>
                {editingId !== null ? "Edit Course" : "Add New Course"}
              </h2>

              <label>Learning Phase</label>

              <select
                name="phase_id"
                value={form.phase_id}
                onChange={handleFormChange}
                required
              >
                <option value="">Select a learning phase</option>

                {phases.map((phase) => (
                  <option key={phase.id} value={phase.id}>
                    Phase {phase.phase_number}: {phase.title}
                  </option>
                ))}
              </select>

              <label>Course Title</label>

              <input
                name="title"
                value={form.title}
                onChange={handleFormChange}
                placeholder="e.g. Complete HTML Course"
                required
              />

              <label>Description</label>

              <textarea
                name="description"
                value={form.description}
                onChange={handleFormChange}
                placeholder="Describe your course..."
                rows="4"
              />

              <label>Thumbnail Image URL</label>

              <input
                name="thumbnail_url"
                type="url"
                value={form.thumbnail_url}
                onChange={handleFormChange}
                placeholder="https://example.com/image.jpg"
              />

              <label>Course Position</label>

              <input
                name="position"
                type="number"
                min="1"
                value={form.position}
                onChange={handleFormChange}
              />

              <div className="course-form-actions">
                <button type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : editingId !== null
                      ? "Update Course"
                      : "Create Course"}
                </button>

                {editingId !== null && (
                  <button type="button" onClick={resetForm}>
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            {/* COURSE LIST */}

            <div className="course-list-header">
              <h2>All Courses ({courses.length})</h2>

              <button
                type="button"
                onClick={() => {
                  fetchCourses();
                  fetchModules();
                  fetchLessons();
                }}
                disabled={loadingCourses}
              >
                {loadingCourses ? "Loading..." : "Refresh"}
              </button>
            </div>

            {loadingCourses ? (
              <p>Loading courses...</p>
            ) : courses.length === 0 ? (
              <p>No courses found. Create your first course above.</p>
            ) : (
              <div className="course-list">

                {courses.map((course) => {
                  const courseModules = modules.filter(
                    (module) =>
                      Number(module.course_id) === Number(course.id)
                  );

                  const isExpanded =
                    Number(expandedCourseId) === Number(course.id);

                  return (
                    <article
                      className="course-admin-card"
                      key={course.id}
                    >
                      {course.thumbnail_url && (
                        <img
                          src={course.thumbnail_url}
                          alt={course.title}
                        />
                      )}

                      <div className="course-admin-info">

                        <h3>{course.title}</h3>

                        <p>
                          {course.phases
                            ? `Phase ${course.phases.phase_number}: ${course.phases.title}`
                            : "Learning Phase"}
                        </p>

                        <p>{course.description}</p>

                        <span
                          className={
                            course.is_published
                              ? "course-published"
                              : "course-draft"
                          }
                        >
                          {course.is_published ? "Published" : "Draft"}
                        </span>

                        <div className="course-card-actions">

                          <button
                            type="button"
                            onClick={() => handleEditCourse(course)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePublishToggle(course)}
                          >
                            {course.is_published ? "Unpublish" : "Publish"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCourse(course)}
                          >
                            Delete
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleCourseModules(course.id)}
                          >
                            {isExpanded
                              ? "Hide Modules"
                              : `Manage Modules (${courseModules.length})`}
                          </button>

                        </div>

                        {/* MODULES */}

                        {isExpanded && (
                          <div className="admin-panel">

                            <h3>
                              Modules: {course.title}
                            </h3>

                            <form
                              className="course-form"
                              onSubmit={handleSaveModule}
                            >
                              <h4>
                                {editingModuleId !== null
                                  ? "Edit Module"
                                  : "Add New Module"}
                              </h4>

                              <label>Module Title</label>

                              <input
                                name="title"
                                value={moduleForm.title}
                                onChange={handleModuleFormChange}
                                placeholder="e.g. HTML Fundamentals"
                                required
                              />

                              <label>Module Description</label>

                              <textarea
                                name="description"
                                value={moduleForm.description}
                                onChange={handleModuleFormChange}
                                placeholder="Describe this module..."
                                rows="3"
                              />

                              <label>Module Position</label>

                              <input
                                name="position"
                                type="number"
                                min="1"
                                value={moduleForm.position}
                                onChange={handleModuleFormChange}
                              />

                              <div className="course-form-actions">
                                <button
                                  type="submit"
                                  disabled={savingModule}
                                >
                                  {savingModule
                                    ? "Saving..."
                                    : editingModuleId !== null
                                      ? "Update Module"
                                      : "Create Module"}
                                </button>

                                {editingModuleId !== null && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      resetModuleForm();
                                      setModuleForm({
                                        ...emptyModuleForm,
                                        course_id: String(course.id),
                                      });
                                    }}
                                  >
                                    Cancel Edit
                                  </button>
                                )}
                              </div>
                            </form>

                            <h4>
                              All Modules ({courseModules.length})
                            </h4>

                            {courseModules.length === 0 ? (
                              <p>No modules yet.</p>
                            ) : (
                              <div className="course-list">

                                {courseModules.map((module) => {
                                  const moduleLessons = lessons.filter(
                                    (lesson) =>
                                      Number(lesson.module_id) ===
                                      Number(module.id)
                                  );

                                  const moduleExpanded =
                                    Number(expandedModuleId) ===
                                    Number(module.id);

                                  return (
                                    <article
                                      className="course-admin-card"
                                      key={module.id}
                                    >
                                      <div className="course-admin-info">

                                        <h3>
                                          Module {module.position}: {module.title}
                                        </h3>

                                        <p>{module.description}</p>

                                        <span
                                          className={
                                            module.is_published
                                              ? "course-published"
                                              : "course-draft"
                                          }
                                        >
                                          {module.is_published
                                            ? "Published"
                                            : "Draft"}
                                        </span>

                                        <div className="course-card-actions">

                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleEditModule(module)
                                            }
                                          >
                                            Edit
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleModulePublishToggle(module)
                                            }
                                          >
                                            {module.is_published
                                              ? "Unpublish"
                                              : "Publish"}
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleDeleteModule(module)
                                            }
                                          >
                                            Delete
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleModuleLessons(module)
                                            }
                                          >
                                            {moduleExpanded
                                              ? "Hide Lessons"
                                              : `Manage Lessons (${moduleLessons.length})`}
                                          </button>

                                        </div>

                                        {/* LESSONS */}

                                        {moduleExpanded && (
                                          <div className="admin-panel">

                                            <h4>
                                              Lessons: {module.title}
                                            </h4>

                                            <form
                                              className="course-form"
                                              onSubmit={handleSaveLesson}
                                            >
                                              <h4>
                                                {editingLessonId !== null
                                                  ? "Edit Lesson"
                                                  : "Add New Lesson"}
                                              </h4>

                                              <label>Lesson Title</label>

                                              <input
                                                name="title"
                                                value={lessonForm.title}
                                                onChange={handleLessonFormChange}
                                                placeholder="e.g. Introduction to HTML"
                                                required
                                              />

                                              <label>Lesson Description</label>

                                              <textarea
                                                name="description"
                                                value={lessonForm.description}
                                                onChange={handleLessonFormChange}
                                                placeholder="What will students learn?"
                                                rows="3"
                                              />

                                              <label>Video URL</label>

                                              <input
                                                name="video_url"
                                                type="url"
                                                value={lessonForm.video_url}
                                                onChange={handleLessonFormChange}
                                                placeholder="https://www.youtube.com/watch?v=..."
                                              />

                                              <label>
                                                Duration (seconds)
                                              </label>

                                              <input
                                                name="duration_seconds"
                                                type="number"
                                                min="0"
                                                value={lessonForm.duration_seconds}
                                                onChange={handleLessonFormChange}
                                                placeholder="e.g. 600"
                                              />

                                              <label>Lesson Position</label>

                                              <input
                                                name="position"
                                                type="number"
                                                min="1"
                                                value={lessonForm.position}
                                                onChange={handleLessonFormChange}
                                              />

                                              <div className="course-form-actions">
                                                <button
                                                  type="submit"
                                                  disabled={savingLesson}
                                                >
                                                  {savingLesson
                                                    ? "Saving..."
                                                    : editingLessonId !== null
                                                      ? "Update Lesson"
                                                      : "Create Lesson"}
                                                </button>

                                                {editingLessonId !== null && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      resetLessonForm();
                                                      setLessonForm({
                                                        ...emptyLessonForm,
                                                        module_id: String(module.id),
                                                      });
                                                    }}
                                                  >
                                                    Cancel Edit
                                                  </button>
                                                )}
                                              </div>
                                            </form>

                                            <h4>
                                              All Lessons ({moduleLessons.length})
                                            </h4>

                                            {moduleLessons.length === 0 ? (
                                              <p>
                                                No lessons yet. Create your first lesson above.
                                              </p>
                                            ) : (
                                              <div className="course-list">

                                                {moduleLessons.map((lesson) => (
                                                  <article
                                                    className="course-admin-card"
                                                    key={lesson.id}
                                                  >
                                                    <div className="course-admin-info">

                                                      <h3>
                                                        Lesson {lesson.position}: {lesson.title}
                                                      </h3>

                                                      <p>
                                                        {lesson.description}
                                                      </p>

                                                      <p>
                                                        Duration:{" "}
                                                        {lesson.duration_seconds == null
                                                          ? "Not set"
                                                          : `${Math.floor(lesson.duration_seconds / 60)} min ${lesson.duration_seconds % 60} sec`}
                                                      </p>

                                                      {lesson.video_url && (
                                                        <p>
                                                          <a
                                                            href={lesson.video_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                          >
                                                            Open lesson video
                                                          </a>
                                                        </p>
                                                      )}

                                                      <span
                                                        className={
                                                          lesson.is_published
                                                            ? "course-published"
                                                            : "course-draft"
                                                        }
                                                      >
                                                        {lesson.is_published
                                                          ? "Published"
                                                          : "Draft"}
                                                      </span>

                                                      <div className="course-card-actions">

                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            handleEditLesson(lesson)
                                                          }
                                                        >
                                                          Edit
                                                        </button>

                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            handleLessonPublishToggle(lesson)
                                                          }
                                                        >
                                                          {lesson.is_published
                                                            ? "Unpublish"
                                                            : "Publish"}
                                                        </button>

                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            handleDeleteLesson(lesson)
                                                          }
                                                        >
                                                          Delete
                                                        </button>

                                                      </div>
                                                    </div>
                                                  </article>
                                                ))}

                                              </div>
                                            )}

                                          </div>
                                        )}

                                      </div>
                                    </article>
                                  );
                                })}

                              </div>
                            )}

                          </div>
                        )}

                      </div>
                    </article>
                  );
                })}

              </div>
            )}

          </section>
        )}

        {/* STUDENTS */}

        {activeTab === "students" && (
          <section className="admin-panel">
            <h1>Student Management</h1>
            <p>
              Student management will be added in a later step.
            </p>
          </section>
        )}

      </main>
    </div>
  );
}

export default Admin;
