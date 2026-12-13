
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
  const [activeTab, setActiveTab] = useState("dashboard");

  const [loadingCourses, setLoadingCourses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const emptyForm = {
    phase_id: "",
    title: "",
    description: "",
    thumbnail_url: "",
    position: 1,
  };

  const [form, setForm] = useState(emptyForm);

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
      setError("Your account does not have administrator permission.");
    } else {
      setAuthorized(true);
      setError("");
      await fetchPhases();
      await fetchCourses();
    }

    setChecking(false);
  }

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
          if (mounted) checkAdmin(newSession?.user);
        }, 0);
      });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) setError(error.message);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setAuthorized(false);
    setSession(null);
  }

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
      `Delete "${course.title}"? This may also affect related modules and lessons.`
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

  if (checking) {
    return (
      <div className="admin-loading">
        Checking administrator access...
      </div>
    );
  }

  if (!session || !authorized) {
    return (
      <div className="admin-login-page">
        <form className="admin-login-card" onSubmit={handleLogin}>
          <div className="admin-logo">CODEBRIDGE ACADEMY</div>
          <h1>Administrator Login</h1>
          <p>Sign in to manage your learning platform.</p>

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

          {error && <div className="admin-error">{error}</div>}

          <button type="submit">Sign In</button>
          <a href="/">Return to Homepage</a>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-logo">CODEBRIDGE</div>
        <p className="sidebar-subtitle">ACADEMY ADMIN</p>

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
            }}
          >
            Courses
          </button>

          <button
            className={activeTab === "students" ? "active" : ""}
            onClick={() => setActiveTab("students")}
          >
            Students
          </button>
        </nav>

        <button className="logout-button" onClick={handleLogout}>
          Sign Out
        </button>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <h2>Administrator Dashboard</h2>
            <p>Manage your learning platform.</p>
          </div>
          <span className="admin-badge">Administrator</span>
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
            </div>

            <section className="admin-panel">
              <h2>Learning Phases</h2>

              {phases.map((phase) => (
                <div className="admin-phase-row" key={phase.id}>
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

        {activeTab === "phases" && (
          <section className="admin-panel">
            <h1>Learning Phases</h1>
            <p>Manage your learning phases.</p>

            {phases.map((phase) => (
              <div className="admin-phase-row" key={phase.id}>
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

        {activeTab === "courses" && (
          <section className="admin-panel">
            <h1>Course Management</h1>
            <p>Create and manage your academy courses.</p>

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
                  <button
                    type="button"
                    onClick={resetForm}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            <div className="course-list-header">
              <h2>All Courses ({courses.length})</h2>
              <button
                type="button"
                onClick={fetchCourses}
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
                {courses.map((course) => (
                  <article className="course-admin-card" key={course.id}>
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

                      <span className={
                        course.is_published
                          ? "course-published"
                          : "course-draft"
                      }>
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
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "students" && (
          <section className="admin-panel">
            <h1>Student Management</h1>
            <p>Student management will be added in a later step.</p>
          </section>
        )}
      </main>
    </div>
  );
}

export default Admin;
