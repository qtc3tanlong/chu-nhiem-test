const fs = require('fs');
let code = fs.readFileSync('src/components/TeacherSettingsModal.tsx', 'utf-8');
const modalCode = `

      {/* CUSTOM RESET CONFIRM MODAL */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-rose-200">
            <div className="flex items-center space-x-2 text-rose-600 mb-4 pb-4 border-b border-rose-100">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-sm font-black">XÁC NHẬN XÓA TOÀN BỘ DỮ LIỆU LỚP</h3>
            </div>
            
            <p className="text-xs text-gray-700 leading-relaxed mb-4">
              CẢNH BÁO: Dữ liệu bị xóa sẽ <strong>KHÔNG THỂ KHÔI PHỤC</strong> trừ khi thầy/cô đã tải file sao lưu (backup).<br /><br />
              Nếu đã chắc chắn muốn làm mới lớp, vui lòng gõ chữ <strong>XOA</strong> vào ô bên dưới:
            </p>
            
            <input
              type="text"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-300 bg-gray-50 text-sm font-bold text-center uppercase focus:border-rose-500 focus:ring-2 focus:ring-rose-200 transition-all outline-hidden mb-6"
              placeholder="Nhập chữ XOA"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value.toUpperCase())}
              disabled={isResettingSystem}
            />
            
            <div className="flex space-x-3">
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  setResetConfirmText('');
                }}
                disabled={isResettingSystem}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all disabled:opacity-50"
              >
                HỦY THAO TÁC
              </button>
              <button
                type="button"
                disabled={resetConfirmText !== 'XOA' || isResettingSystem}
                onClick={async () => {
                  try {
                    setIsResettingSystem(true);
                    const res = await api.resetSystem();
                    alert(res.message);
                    window.location.reload();
                  } catch (e: any) {
                    alert('Lỗi: ' + e.message);
                    setIsResettingSystem(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2 shadow-sm"
              >
                {isResettingSystem ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>ĐANG XÓA...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>XÓA DỮ LIỆU</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
`;
code = code.replace(/    <\/div>\n  \);\n};\n$/, '    </div>' + modalCode + '\n  );\n};\n');
fs.writeFileSync('src/components/TeacherSettingsModal.tsx', code);
