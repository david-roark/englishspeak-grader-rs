use calamine::{open_workbook, Data, Reader, Xlsx};
use grader_core::database::{Database, NewAssessment};
use grader_core::export::{
    default_batch_export_path, default_export_path, export_batch_to_excel, export_to_excel,
    safe_sheet_title, slug,
};
use grader_core::prompts::PromptProfile;
use grader_core::rubrics::{AssignmentImage, Criterion, CriterionLevel, GradingAssignment, Rubric};
use grader_core::schemas::{AssessmentResult, CriterionScore, Evidence, StudentAssessment};
use tempfile::TempDir;

fn sample_result() -> AssessmentResult {
    AssessmentResult {
        task_summary: "Presentation about hobbies".into(),
        detected_language: "English".into(),
        general_notes: "Good class energy".into(),
        students: vec![
            StudentAssessment {
                student_name: "An".into(),
                name_confident: true,
                criteria: vec![CriterionScore {
                    criterion: "Fluency and Coherence".into(),
                    score: 6.5,
                    max_score: 9.0,
                    comment: "Tốt".into(),
                }],
                total_score: 6.5,
                max_total_score: 9.0,
                overall_level: "Band 6.5".into(),
                strengths: vec!["Trôi chảy".into()],
                weaknesses: vec!["Lặp từ".into()],
                improvement_suggestions: vec!["Đa dạng từ nối".into()],
                practice_directions: vec!["Shadowing".into()],
                evidence: vec![Evidence {
                    timestamp: "00:15".into(),
                    quote: "My hobby is reading.".into(),
                    note: "Rõ ràng".into(),
                }],
                sentence_upgrades: vec![grader_core::SentenceUpgrade {
                    original: "I very like reading.".into(),
                    improved: "I really enjoy reading.".into(),
                    explanation: "Không dùng very trực tiếp trước động từ like.".into(),
                }],
                pronunciation_notes: vec![grader_core::PronunciationNote {
                    word_or_phrase: "reading".into(),
                    issue: "Âm /r/ hơi nhẹ".into(),
                    tip: "Cong nhẹ đầu lưỡi khi phát âm /r/.".into(),
                }],
                coach_summary: "An nói tự tin, cần chú ý dùng trạng từ phù hợp hơn.".into(),
                deep_analysis_md: String::new(),
            },
            StudentAssessment {
                student_name: "Học sinh 2".into(),
                name_confident: false,
                criteria: vec![CriterionScore {
                    criterion: "Fluency and Coherence".into(),
                    score: 5.5,
                    max_score: 9.0,
                    comment: "Cần tự tin hơn".into(),
                }],
                total_score: 5.5,
                max_total_score: 9.0,
                overall_level: "Band 5.5".into(),
                strengths: vec!["Ý tưởng tốt".into()],
                weaknesses: vec!["Ngập ngừng".into()],
                improvement_suggestions: vec!["Luyện nói chậm".into()],
                practice_directions: vec!["Ghi âm".into()],
                evidence: vec![],
                sentence_upgrades: vec![],
                pronunciation_notes: vec![],
                coach_summary: String::new(),
                deep_analysis_md: String::new(),
            },
        ],
    }
}

#[test]
fn test_db_init_seeds_rubrics_and_prompt() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    let rubrics = db.list_rubrics().unwrap();
    assert_eq!(rubrics.len(), 5);
    assert!(rubrics.iter().all(|r| r.is_builtin));

    let prompt = db.load_prompt_profile().unwrap();
    assert_eq!(prompt.id, "default");
    assert!(prompt.task_types.contains_key("presentation"));
}

#[test]
fn test_settings_crud() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    assert_eq!(db.get_setting("gemini_api_key").unwrap(), None);
    db.set_setting("gemini_api_key", "AIzaTest123").unwrap();
    assert_eq!(
        db.get_setting("gemini_api_key").unwrap().as_deref(),
        Some("AIzaTest123")
    );
    db.set_setting("gemini_api_key", "AIzaUpdated").unwrap();
    assert_eq!(
        db.get_setting("gemini_api_key").unwrap().as_deref(),
        Some("AIzaUpdated")
    );
    db.delete_setting("gemini_api_key").unwrap();
    assert_eq!(db.get_setting("gemini_api_key").unwrap(), None);
}

#[test]
fn test_custom_rubric_crud_and_clone() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    let custom = Rubric {
        id: "my_rubric".into(),
        name: "Rubric Của Tôi".into(),
        description: "Mô tả".into(),
        scale_note: "0-10".into(),
        is_builtin: false,
        scoring_mode: "weighted_avg".into(),
        target_scale: Some(10.0),
        rounding_step: Some(0.5),
        criteria: vec![
            Criterion::new("Nội dung", "ý tưởng", 0.0, 10.0)
                .with_weight(60.0)
                .with_levels(vec![CriterionLevel {
                    label: "Tốt".into(),
                    score_range: "8.5–10".into(),
                    description: "Đủ ý, mạch lạc".into(),
                }]),
            Criterion::new("Phát âm", "rõ", 0.0, 10.0).with_weight(40.0),
        ],
    };
    db.save_custom_rubric(&custom).unwrap();
    let loaded = db.get_rubric("my_rubric").unwrap().unwrap();
    assert!(!loaded.is_builtin);
    assert_eq!(loaded.scoring_mode, "weighted_avg");
    assert_eq!(loaded.target_scale, Some(10.0));
    assert_eq!(loaded.rounding_step, Some(0.5));
    assert_eq!(loaded.criteria.len(), 2);
    assert_eq!(loaded.criteria[0].weight, 60.0);
    assert_eq!(loaded.criteria[0].levels.len(), 1);

    // Clone built-in rubric
    let cloned = db
        .clone_rubric("ielts_speaking", "ielts_custom", "IELTS Lớp 10")
        .unwrap();
    assert!(!cloned.is_builtin);
    assert_eq!(cloned.criteria.len(), 4);

    // Reject modifying/deleting built-in
    let mut collision = custom.clone();
    collision.id = "ielts_speaking".into();
    assert!(db.save_custom_rubric(&collision).is_err());
    assert!(db.delete_custom_rubric("ielts_speaking").is_err());

    db.delete_custom_rubric("my_rubric").unwrap();
    assert!(db.get_rubric("my_rubric").unwrap().is_none());
}

#[test]
fn test_prompt_profile_save_and_reset() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    let mut p = db.load_prompt_profile().unwrap();
    p.system_instruction = "Custom instruction".into();
    p.temperature = 0.15;
    p.strictness = "strict".into();
    db.save_prompt_profile(&p).unwrap();
    let loaded = db.load_prompt_profile().unwrap();
    assert_eq!(loaded.system_instruction, "Custom instruction");
    assert!((loaded.temperature - 0.15).abs() < 1e-5);
    assert_eq!(loaded.strictness, "strict");

    let cloned = db
        .clone_prompt_profile("default", "ielts_strict", "IELTS Khắt khe")
        .unwrap();
    assert_eq!(cloned.id, "ielts_strict");
    db.set_active_prompt_profile("ielts_strict").unwrap();
    assert_eq!(db.active_prompt_profile_id().unwrap(), "ielts_strict");
    assert!(db.list_prompt_profiles().unwrap().len() >= 2);
    assert!(db.delete_prompt_profile("default").is_err());

    db.delete_prompt_profile("ielts_strict").unwrap();
    assert_eq!(db.active_prompt_profile_id().unwrap(), "default");

    let reset = db.reset_prompt_profile().unwrap();
    assert_eq!(reset, PromptProfile::default());
}

#[test]
fn test_assessment_roundtrip_search_rename_and_delete() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    let res = sample_result();
    let id1 = db
        .save_assessment(&NewAssessment {
            video_name: "bai1.mp4",
            video_path: Some("/tmp/bai1.mp4"),
            video_size_bytes: Some(1024),
            rubric_id: "ielts_speaking",
            rubric_name: "IELTS Speaking",
            task_type: "presentation",
            model: "gemini-flash-lite-latest",
            feedback_lang: "vi",
            media_resolution: "low",
            duration_ms: Some(1500),
            result: &res,
        })
        .unwrap();

    let detail = db.get_assessment(id1).unwrap().unwrap();
    assert_eq!(detail.students.len(), 2);
    assert_eq!(detail.students[0].assessment.sentence_upgrades.len(), 1);
    assert_eq!(
        detail.students[0].assessment.sentence_upgrades[0].improved,
        "I really enjoy reading."
    );
    assert_eq!(detail.students[0].assessment.pronunciation_notes.len(), 1);
    assert_eq!(
        detail.students[0].assessment.coach_summary,
        "An nói tự tin, cần chú ý dùng trạng từ phù hợp hơn."
    );
    assert_eq!(detail.students[1].assessment.student_name, "Học sinh 2");
    assert!(!detail.students[1].assessment.name_confident);

    // Inline student rename!
    let hs2_id = detail.students[1].id;
    db.rename_student(hs2_id, "Trần Minh Bình").unwrap();

    let updated = db.get_assessment(id1).unwrap().unwrap();
    assert_eq!(
        updated.students[1].assessment.student_name,
        "Trần Minh Bình"
    );
    assert_eq!(updated.students[1].original_ai_name, "Học sinh 2");
    assert!(updated.students[1].assessment.name_confident);

    // Search by renamed student name
    let hits = db.list_assessments(Some("Minh Bình"), 50).unwrap();
    assert_eq!(hits.len(), 1);
    assert!(hits[0].student_names.contains("Trần Minh Bình"));

    let no_hits = db.list_assessments(Some("Không tồn tại"), 50).unwrap();
    assert!(no_hits.is_empty());

    // Save deep analysis markdown for student 1 and verify roundtrip
    let hs1_id = detail.students[0].id;
    db.update_student_deep_analysis(hs1_id, "## Lộ trình 7 ngày\n- Ngày 1: Luyện âm cuối.")
        .unwrap();
    let after_deep = db.get_assessment(id1).unwrap().unwrap();
    assert_eq!(
        after_deep.students[0].assessment.deep_analysis_md,
        "## Lộ trình 7 ngày\n- Ngày 1: Luyện âm cuối."
    );

    db.delete_assessment(id1).unwrap();
    assert!(db.get_assessment(id1).unwrap().is_none());
}

#[test]
fn test_export_to_excel_structure_and_sheet_helpers() {
    let dir = TempDir::new().unwrap();
    let out_path = dir.path().join("ket_qua.xlsx");
    let res = sample_result();

    export_to_excel(&res, "bai1.mp4", "IELTS Speaking", &out_path).unwrap();
    assert!(out_path.exists());

    let mut wb: Xlsx<_> = open_workbook(&out_path).unwrap();
    let names = wb.sheet_names().to_vec();
    assert_eq!(names.len(), 1 + res.students.len());
    assert_eq!(names[0], "Tổng quan");

    let range = wb.worksheet_range("Tổng quan").unwrap();
    assert_eq!(range.get((2, 1)), Some(&Data::String("bai1.mp4".into())));
    assert_eq!(
        range.get((3, 1)),
        Some(&Data::String("IELTS Speaking".into()))
    );
    assert_eq!(range.get((5, 1)), Some(&Data::String("English".into())));
    assert_eq!(range.get((9, 0)), Some(&Data::String("An".into())));
    assert_eq!(range.get((9, 1)), Some(&Data::Float(6.5)));

    // Helper checks
    let long_title = safe_sheet_title(&"A".repeat(100), 1);
    assert!(long_title.chars().count() <= 31);
    assert!(long_title.starts_with("1. "));

    let cleaned = safe_sheet_title("Tên/có:ký*tự[cấm]", 2);
    assert!(!cleaned.chars().any(|c| ":\\/?*[]".contains(c)));
    assert_eq!(safe_sheet_title("   ", 3), "3. HS 3");

    assert_eq!(slug("bai noi 1"), "bai_noi_1");
    assert_eq!(slug("a/b*c"), "a_b_c");
    assert_eq!(slug(""), "ket_qua");
    assert_eq!(slug("!!!"), "ket_qua");

    let auto = default_export_path(dir.path(), "my video.mp4");
    assert_eq!(auto.extension().and_then(|s| s.to_str()), Some("xlsx"));
}

#[test]
fn test_grading_assignment_crud_with_images() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    assert!(db.list_grading_assignments().unwrap().is_empty());

    let assignment = GradingAssignment {
        id: "lop8a_unit5".into(),
        name: "Lớp 8A - Speaking Unit 5".into(),
        mode: "flexible".into(),
        rubric_id: None,
        max_score: 20.0,
        rounding_step: Some(0.25),
        requirements: "Trả lời đủ 3 câu hỏi trên slide.".into(),
        task_type: "presentation".into(),
        feedback_lang: "vi".into(),
        prompt_profile_id: Some("default".into()),
        images: vec![AssignmentImage {
            name: "slide1.png".into(),
            mime_type: "image/png".into(),
            data_base64: "ZmFrZV9wbmc=".into(),
        }],
        updated_at: String::new(),
    };

    let saved = db.save_grading_assignment(&assignment).unwrap();
    assert!(!saved.updated_at.is_empty());
    assert_eq!(saved.images.len(), 1);

    let list = db.list_grading_assignments().unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].name, "Lớp 8A - Speaking Unit 5");
    assert_eq!(list[0].max_score, 20.0);
    assert_eq!(list[0].rounding_step, Some(0.25));

    // Update existing assignment
    let mut updated_input = saved.clone();
    updated_input.requirements = "Cập nhật yêu cầu mới".into();
    updated_input.images.push(AssignmentImage {
        name: "slide2.jpg".into(),
        mime_type: "image/jpeg".into(),
        data_base64: "ZmFrZV9qcGc=".into(),
    });
    db.save_grading_assignment(&updated_input).unwrap();

    let reloaded = db.get_grading_assignment("lop8a_unit5").unwrap().unwrap();
    assert_eq!(reloaded.requirements, "Cập nhật yêu cầu mới");
    assert_eq!(reloaded.images.len(), 2);

    // Validation guards
    let mut bad = updated_input.clone();
    bad.name = "   ".into();
    assert!(db.save_grading_assignment(&bad).is_err());
    bad.name = "Valid".into();
    bad.max_score = 0.0;
    assert!(db.save_grading_assignment(&bad).is_err());

    // Delete
    db.delete_grading_assignment("lop8a_unit5").unwrap();
    assert!(db.get_grading_assignment("lop8a_unit5").unwrap().is_none());
}

#[test]
fn test_update_student_evaluation_and_batch_export() {
    let dir = TempDir::new().unwrap();
    let db = Database::new(dir.path().join("grader.db"));
    db.init().unwrap();

    let res = sample_result();
    let id1 = db
        .save_assessment(&NewAssessment {
            video_name: "video1.mp4",
            video_path: "/tmp/video1.mp4".into(),
            video_size_bytes: Some(1000),
            rubric_id: "ielts_speaking",
            rubric_name: "IELTS Speaking",
            task_type: "presentation",
            model: "gemini-2.5-flash-lite",
            feedback_lang: "vi",
            media_resolution: "low",
            duration_ms: Some(2500),
            result: &res,
        })
        .unwrap();

    let id2 = db
        .save_assessment(&NewAssessment {
            video_name: "video2.mp4",
            video_path: "/tmp/video2.mp4".into(),
            video_size_bytes: Some(1200),
            rubric_id: "ielts_speaking",
            rubric_name: "IELTS Speaking",
            task_type: "presentation",
            model: "gemini-2.5-flash-lite",
            feedback_lang: "vi",
            media_resolution: "low",
            duration_ms: Some(3000),
            result: &res,
        })
        .unwrap();

    let detail1 = db.get_assessment(id1).unwrap().unwrap();
    let student_id = detail1.students[0].id;

    db.update_student_evaluation(
        student_id,
        8.0,
        9.0,
        "Band 8.0",
        &[CriterionScore {
            criterion: "Fluency and Coherence".into(),
            score: 8.0,
            max_score: 9.0,
            comment: "Giáo viên nâng điểm sau khi nghe kỹ.".into(),
        }],
        &["Phát âm chuẩn".into(), "Tự tin".into()],
        &["Cần thêm ví dụ".into()],
        &["Luyện mở rộng ý".into()],
        &["Ghi âm 2 phút mỗi ngày".into()],
    )
    .unwrap();

    let updated1 = db.get_assessment(id1).unwrap().unwrap();
    assert_eq!(updated1.students[0].assessment.total_score, 8.0);
    assert_eq!(updated1.students[0].assessment.overall_level, "Band 8.0");
    assert_eq!(
        updated1.students[0].assessment.criteria[0].comment,
        "Giáo viên nâng điểm sau khi nghe kỹ."
    );
    assert_eq!(updated1.students[0].assessment.strengths.len(), 2);

    let detail2 = db.get_assessment(id2).unwrap().unwrap();
    let batch_path = default_batch_export_path(dir.path());
    export_batch_to_excel(&[updated1, detail2], &batch_path).unwrap();
    assert!(batch_path.exists());

    let mut wb: Xlsx<_> = open_workbook(&batch_path).unwrap();
    assert_eq!(
        wb.sheet_names(),
        vec!["Bảng điểm tổng hợp", "Chi tiết tiêu chí"]
    );
    let summary = wb.worksheet_range("Bảng điểm tổng hợp").unwrap();
    assert_eq!(summary.get((3, 3)), Some(&Data::String("An".into())));
    assert_eq!(summary.get((3, 6)), Some(&Data::Float(8.0)));
    assert_eq!(summary.get((4, 6)), Some(&Data::Float(5.5)));
    assert_eq!(summary.get((5, 6)), Some(&Data::Float(6.5)));
}
