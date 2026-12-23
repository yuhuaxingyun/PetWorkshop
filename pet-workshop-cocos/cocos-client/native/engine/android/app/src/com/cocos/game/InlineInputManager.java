package com.cocos.game;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import com.cocos.lib.JsbBridge;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class InlineInputManager {
    private static final InlineInputManager INSTANCE = new InlineInputManager();

    private static final int BG_COLOR = Color.rgb(233, 237, 223);
    private static final int TEXT_COLOR = Color.rgb(56, 76, 62);
    private static final int HINT_COLOR = Color.rgb(125, 137, 118);

    private WeakReference<Activity> activityRef = new WeakReference<>(null);
    private WeakReference<FrameLayout> containerRef = new WeakReference<>(null);
    private final Map<String, EditText> fields = new HashMap<>();
    private final Map<String, String> nextIds = new HashMap<>();
    private final Map<String, Boolean> passwordModes = new HashMap<>();
    private String lastPayloadJson = null;
    private boolean suppressChange = false;

    private final View.OnLayoutChangeListener layoutListener =
            (v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                if ((right - left) != (oldRight - oldLeft) || (bottom - top) != (oldBottom - oldTop)) {
                    relayout();
                }
            };

    private InlineInputManager() {}

    public static InlineInputManager shared() {
        return INSTANCE;
    }

    public void attach(Activity activity) {
        if (activity == null) return;
        activityRef = new WeakReference<>(activity);
        View content = activity.findViewById(android.R.id.content);
        if (content instanceof FrameLayout) {
            FrameLayout old = containerRef.get();
            if (old != null && old != content) {
                old.removeOnLayoutChangeListener(layoutListener);
            }
            FrameLayout frame = (FrameLayout) content;
            frame.removeOnLayoutChangeListener(layoutListener);
            frame.addOnLayoutChangeListener(layoutListener);
            containerRef = new WeakReference<>(frame);
        }
        relayout();
    }

    public void handleBridgeCommand(String command, String payload) {
        if (command == null || !command.startsWith("inlineInput:")) return;
        Activity activity = activityRef.get();
        if (activity == null || activity.isFinishing()) return;
        activity.runOnUiThread(() -> {
            switch (command) {
                case "inlineInput:clear":
                    clear();
                    break;
                case "inlineInput:blur":
                    blur();
                    break;
                case "inlineInput:sync":
                    sync(payload);
                    break;
                case "inlineInput:focus":
                    focus(payload);
                    break;
                default:
                    break;
            }
        });
    }

    public void relayout() {
        if (lastPayloadJson != null && !fields.isEmpty()) {
            sync(lastPayloadJson);
        }
    }

    public void blur() {
        Activity activity = activityRef.get();
        View focused = activity != null ? activity.getCurrentFocus() : null;
        for (EditText et : fields.values()) {
            et.clearFocus();
        }
        if (activity != null) {
            InputMethodManager imm =
                    (InputMethodManager) activity.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                View tokenView = focused != null ? focused : containerRef.get();
                if (tokenView != null) {
                    imm.hideSoftInputFromWindow(tokenView.getWindowToken(), 0);
                }
            }
        }
    }

    public void clear() {
        lastPayloadJson = null;
        blur();
        for (EditText et : fields.values()) {
            ViewGroup parent = (ViewGroup) et.getParent();
            if (parent != null) {
                parent.removeView(et);
            }
        }
        fields.clear();
        nextIds.clear();
        passwordModes.clear();
    }

    private void focus(String fieldId) {
        if (fieldId == null) return;
        EditText et = fields.get(fieldId);
        Activity activity = activityRef.get();
        if (et == null || activity == null) return;
        et.requestFocus();
        et.setSelection(et.getText() != null ? et.getText().length() : 0);
        InputMethodManager imm =
                (InputMethodManager) activity.getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) {
            imm.showSoftInput(et, InputMethodManager.SHOW_IMPLICIT);
        }
    }

    private void sync(String json) {
        if (json == null || json.isEmpty()) {
            clear();
            return;
        }
        JSONObject root;
        double designW;
        double designH;
        JSONArray arr;
        try {
            root = new JSONObject(json);
            designW = root.optDouble("designW", 0);
            designH = root.optDouble("designH", 0);
            arr = root.optJSONArray("fields");
        } catch (JSONException e) {
            clear();
            return;
        }
        if (designW <= 0 || designH <= 0 || arr == null || arr.length() == 0) {
            clear();
            return;
        }

        Activity activity = activityRef.get();
        FrameLayout container = containerRef.get();
        if (activity == null || container == null) {
            lastPayloadJson = json;
            return;
        }

        int viewW = container.getWidth();
        int viewH = container.getHeight();
        lastPayloadJson = json;
        if (viewW <= 0 || viewH <= 0) {
            container.post(this::relayout);
            return;
        }

        float scale = (float) Math.min(viewW / designW, viewH / designH);
        float offsetX = (float) ((viewW - designW * scale) * 0.5);
        float offsetY = (float) ((viewH - designH * scale) * 0.5);

        Set<String> activeIds = new HashSet<>();

        for (int i = 0; i < arr.length(); i++) {
            JSONObject spec = arr.optJSONObject(i);
            if (spec == null) continue;
            String id = spec.optString("id", "");
            if (id.isEmpty()) continue;
            activeIds.add(id);

            double sx = spec.optDouble("x", 0);
            double sy = spec.optDouble("y", 0);
            double sw = spec.optDouble("w", 0);
            double sh = spec.optDouble("h", 0);
            String value = spec.optString("value", "");
            String placeholder = spec.optString("placeholder", "");
            boolean password = spec.optBoolean("password", false);
            int maxLength = spec.optInt("maxLength", 64);
            if (maxLength <= 0) maxLength = 64;
            String returnType = spec.optString("returnType", "done");
            String nextId = spec.optString("nextId", "");

            int left = Math.round(offsetX + (float) sx * scale);
            int top = Math.round(offsetY + (float) sy * scale);
            int width = Math.max(1, Math.round((float) sw * scale));
            int height = Math.max(1, Math.round((float) sh * scale));

            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(width, height);
            lp.leftMargin = left;
            lp.topMargin = top;

            EditText field = fields.get(id);
            if (field == null) {
                field = createField(activity, id);
                fields.put(id, field);
                container.addView(field, lp);
            } else {
                field.setLayoutParams(lp);
                if (field.getParent() != container) {
                    ViewGroup p = (ViewGroup) field.getParent();
                    if (p != null) p.removeView(field);
                    container.addView(field, lp);
                }
            }

            int hPad = Math.max(10, Math.round(12f * scale));
            field.setPadding(hPad, 0, hPad, 0);
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(BG_COLOR);
            bg.setCornerRadius(12f * scale);
            field.setBackground(bg);
            field.setTextSize(TypedValue.COMPLEX_UNIT_PX, Math.max(12f, 14f * scale));
            field.setHint(placeholder);
            field.setFilters(new InputFilter[] { new InputFilter.LengthFilter(maxLength) });

            Boolean prevPwd = passwordModes.get(id);
            if (prevPwd == null || prevPwd != password) {
                passwordModes.put(id, password);
                int inputType = password
                        ? (InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD)
                        : (InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
                field.setInputType(inputType);
                field.setTypeface(Typeface.SANS_SERIF);
            }

            int imeAction = "next".equals(returnType)
                    ? EditorInfo.IME_ACTION_NEXT
                    : EditorInfo.IME_ACTION_DONE;
            field.setImeOptions(imeAction | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
            nextIds.put(id, nextId);

            if (!field.hasFocus()) {
                CharSequence current = field.getText();
                if (current == null || !value.equals(current.toString())) {
                    suppressChange = true;
                    field.setText(value);
                    suppressChange = false;
                }
            }
        }

        Iterator<Map.Entry<String, EditText>> it = fields.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<String, EditText> entry = it.next();
            if (!activeIds.contains(entry.getKey())) {
                EditText removed = entry.getValue();
                removed.clearFocus();
                ViewGroup p = (ViewGroup) removed.getParent();
                if (p != null) p.removeView(removed);
                nextIds.remove(entry.getKey());
                passwordModes.remove(entry.getKey());
                it.remove();
            }
        }
    }

    private EditText createField(Activity activity, String fieldId) {
        EditText et = new EditText(activity);
        et.setSingleLine(true);
        et.setMaxLines(1);
        et.setTextColor(TEXT_COLOR);
        et.setHintTextColor(HINT_COLOR);
        et.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        et.setIncludeFontPadding(false);
        et.setTypeface(Typeface.SANS_SERIF);

        et.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (suppressChange) return;
                emitEvent("inlineInput:change", fieldId, s != null ? s.toString() : "");
            }
        });

        et.setOnFocusChangeListener((v, hasFocus) -> {
            if (!hasFocus) {
                CharSequence text = et.getText();
                emitEvent("inlineInput:change", fieldId, text != null ? text.toString() : "");
            }
        });

        et.setOnEditorActionListener((v, actionId, event) -> {
            boolean isAction =
                    actionId == EditorInfo.IME_ACTION_DONE
                            || actionId == EditorInfo.IME_ACTION_NEXT
                            || actionId == EditorInfo.IME_ACTION_GO
                            || (event != null
                                    && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                                    && event.getAction() == KeyEvent.ACTION_DOWN);
            if (!isAction) return false;
            CharSequence text = et.getText();
            String val = text != null ? text.toString() : "";
            emitEvent("inlineInput:change", fieldId, val);
            String nextId = nextIds.get(fieldId);
            if (nextId != null && !nextId.isEmpty() && fields.containsKey(nextId)) {
                focus(nextId);
            } else {
                blur();
                emitEvent("inlineInput:return", fieldId, val);
            }
            return true;
        });
        return et;
    }

    private void emitEvent(String eventName, String fieldId, String value) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("id", fieldId);
            obj.put("value", value != null ? value : "");
            JsbBridge.sendToScript(eventName, obj.toString());
        } catch (JSONException ignored) {
        }
    }
}
