import UIKit

private final class InlineTextField: UITextField {
    let fieldId: String
    var maxLength: Int = 64
    var nextFieldId: String = ""
    var horizontalPadding: CGFloat = 12

    init(fieldId: String, frame: CGRect) {
        self.fieldId = fieldId
        super.init(frame: frame)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func textRect(forBounds bounds: CGRect) -> CGRect {
        bounds.inset(by: UIEdgeInsets(top: 0, left: horizontalPadding, bottom: 0, right: horizontalPadding + 16))
    }

    override func editingRect(forBounds bounds: CGRect) -> CGRect {
        bounds.inset(by: UIEdgeInsets(top: 0, left: horizontalPadding, bottom: 0, right: horizontalPadding + 16))
    }

    override func placeholderRect(forBounds bounds: CGRect) -> CGRect {
        bounds.inset(by: UIEdgeInsets(top: 0, left: horizontalPadding, bottom: 0, right: horizontalPadding + 16))
    }
}

private struct InlineSyncPayload: Decodable {
    let designW: CGFloat
    let designH: CGFloat
    let fields: [InlineFieldSpec]
}

private struct InlineFieldSpec: Decodable {
    let id: String
    let x: CGFloat
    let y: CGFloat
    let w: CGFloat
    let h: CGFloat
    let value: String?
    let placeholder: String?
    let password: Bool?
    let maxLength: Int?
    let returnType: String?
    let nextId: String?
}

@objc(InlineInputManager)
@objcMembers
public final class InlineInputManager: NSObject, UITextFieldDelegate {
    public static let shared = InlineInputManager()

    public var sendToScript: ((String, String) -> Void)?

    private weak var containerView: UIView?
    private var fields: [String: InlineTextField] = [:]
    private var lastPayloadJson: String?

    private override init() {
        super.init()
    }

    public func attach(to view: UIView) {
        if containerView !== view {
            for field in fields.values {
                field.removeFromSuperview()
                view.addSubview(field)
            }
            containerView = view
        }
        relayout()
    }

    public func handleBridgeCommand(_ command: String, payload: String?) {
        guard command.hasPrefix("inlineInput:") else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            switch command {
            case "inlineInput:clear":
                self.clear()
            case "inlineInput:blur":
                self.blur()
            case "inlineInput:sync":
                self.sync(json: payload)
            case "inlineInput:focus":
                if let fieldId = payload, let field = self.fields[fieldId] {
                    field.becomeFirstResponder()
                }
            default:
                break
            }
        }
    }

    public func relayout() {
        guard let json = lastPayloadJson, !fields.isEmpty else { return }
        sync(json: json)
    }

    public func blur() {
        containerView?.endEditing(true)
    }

    public func clear() {
        lastPayloadJson = nil
        containerView?.endEditing(true)
        for field in fields.values {
            field.removeFromSuperview()
        }
        fields.removeAll()
    }

    private func sync(json: String?) {
        guard let json = json, !json.isEmpty,
              let data = json.data(using: .utf8),
              let payload = try? JSONDecoder().decode(InlineSyncPayload.self, from: data),
              payload.designW > 0,
              payload.designH > 0,
              !payload.fields.isEmpty
        else {
            clear()
            return
        }

        guard let container = containerView else {
            lastPayloadJson = json
            return
        }

        lastPayloadJson = json
        let viewSize = container.bounds.size
        guard viewSize.width > 0, viewSize.height > 0 else { return }

        let scale = min(viewSize.width / payload.designW, viewSize.height / payload.designH)
        let offsetX = (viewSize.width - payload.designW * scale) * 0.5
        let offsetY = (viewSize.height - payload.designH * scale) * 0.5

        let bgColor = UIColor(red: 233.0 / 255.0, green: 237.0 / 255.0, blue: 223.0 / 255.0, alpha: 1.0)
        let textColor = UIColor(red: 56.0 / 255.0, green: 76.0 / 255.0, blue: 62.0 / 255.0, alpha: 1.0)
        let placeholderColor = UIColor(red: 125.0 / 255.0, green: 137.0 / 255.0, blue: 118.0 / 255.0, alpha: 1.0)

        var activeIds = Set<String>()

        for spec in payload.fields where !spec.id.isEmpty {
            activeIds.insert(spec.id)
            let frame = CGRect(
                x: offsetX + spec.x * scale,
                y: offsetY + spec.y * scale,
                width: spec.w * scale,
                height: spec.h * scale
            )

            let field: InlineTextField
            if let existing = fields[spec.id] {
                field = existing
                field.frame = frame
                if field.superview !== container {
                    container.addSubview(field)
                }
            } else {
                let created = InlineTextField(fieldId: spec.id, frame: frame)
                created.delegate = self
                created.borderStyle = .none
                created.backgroundColor = bgColor
                created.layer.masksToBounds = true
                created.textColor = textColor
                created.tintColor = textColor
                created.autocorrectionType = .no
                created.autocapitalizationType = .none
                created.spellCheckingType = .no
                created.clearButtonMode = .whileEditing
                created.contentVerticalAlignment = .center
                created.addTarget(self, action: #selector(handleEditingChanged(_:)), for: .editingChanged)
                container.addSubview(created)
                fields[spec.id] = created
                field = created
            }

            field.horizontalPadding = max(10, 12 * scale)
            field.layer.cornerRadius = 12 * scale
            field.font = UIFont.systemFont(ofSize: 14 * scale)

            let isPassword = spec.password ?? false
            if field.isSecureTextEntry != isPassword {
                field.isSecureTextEntry = isPassword
            }
            if #available(iOS 12.0, *) {
                field.textContentType = isPassword ? .oneTimeCode : nil
            }

            let maxLen = spec.maxLength ?? 64
            field.maxLength = maxLen > 0 ? maxLen : 64
            field.returnKeyType = (spec.returnType == "next") ? .next : .done
            field.nextFieldId = spec.nextId ?? ""

            let placeholderText = spec.placeholder ?? ""
            field.attributedPlaceholder = NSAttributedString(
                string: placeholderText,
                attributes: [
                    .foregroundColor: placeholderColor,
                    .font: UIFont.systemFont(ofSize: 13 * scale)
                ]
            )

            let incomingValue = spec.value ?? ""
            if !field.isFirstResponder && field.text != incomingValue {
                field.text = incomingValue
            }
        }

        for (existingId, field) in fields where !activeIds.contains(existingId) {
            if field.isFirstResponder {
                field.resignFirstResponder()
            }
            field.removeFromSuperview()
            fields.removeValue(forKey: existingId)
        }
    }

    private func emitEvent(_ eventName: String, for field: InlineTextField) {
        let payload: [String: String] = [
            "id": field.fieldId,
            "value": field.text ?? ""
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: data, encoding: .utf8)
        else {
            return
        }
        sendToScript?(eventName, json)
    }

    @objc private func handleEditingChanged(_ sender: InlineTextField) {
        // 中文/日文拼音组合期间不截断，等上屏后再校验长度并同步到 JS
        guard sender.markedTextRange == nil else { return }
        let current = sender.text ?? ""
        if sender.maxLength > 0 && current.count > sender.maxLength {
            sender.text = String(current.prefix(sender.maxLength))
        }
        emitEvent("inlineInput:change", for: sender)
    }

    public func textFieldDidEndEditing(_ textField: UITextField) {
        guard let field = textField as? InlineTextField else { return }
        let current = field.text ?? ""
        if field.maxLength > 0 && current.count > field.maxLength {
            field.text = String(current.prefix(field.maxLength))
        }
        emitEvent("inlineInput:change", for: field)
    }

    public func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        guard let field = textField as? InlineTextField else { return true }
        emitEvent("inlineInput:change", for: field)
        if !field.nextFieldId.isEmpty, let nextField = fields[field.nextFieldId] {
            nextField.becomeFirstResponder()
        } else {
            field.resignFirstResponder()
            emitEvent("inlineInput:return", for: field)
        }
        return true
    }
}
