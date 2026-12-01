# Review trước khi sang phase mới

Review code hiện tại trước khi làm Phase [N+1]. Kiểm tra:
- Có hằng số gameplay nào nằm ngoài `config.ts` không?
- Có rò bộ nhớ không (geometry/material/listener không dispose, pool không trả)?
- Logic có phụ thuộc FPS không (phải dùng fixed-step)?
- Module nào đang làm quá nhiều việc, nên tách thế nào cho người mới đọc hiểu?
- Phase [N+1] sẽ vướng ở đâu?

Trả về danh sách vấn đề xếp theo mức độ, kèm cách sửa ngắn gọn. **Chưa sửa code** khi tôi chưa đồng ý.
