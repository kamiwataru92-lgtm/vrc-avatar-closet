// 改変クローゼット（Kaihen Closet）用：シェイプキーのコピー／貼り付け、改変アバターの unitypackage 書き出し
// このファイルを Unity プロジェクトの Assets/Editor フォルダに入れてください。
// 使い方：Hierarchy でアバターを右クリック →「Kaihen Closet」→ コピー / 貼り付け / unitypackageで保存
//        （メニューの Tools →「Kaihen Closet」からも使えます）
#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEngine;

public static class KaihenClosetShapeKeys
{
    [Serializable] class Key { public string name; public float value; }
    [Serializable] class MeshKeys { public string mesh; public List<Key> keys = new List<Key>(); }
    [Serializable] class Data { public string kaihenCloset = "shapekeys"; public List<MeshKeys> meshes = new List<MeshKeys>(); }

    static GameObject Target()
    {
        var go = Selection.activeGameObject;
        if (go == null) EditorUtility.DisplayDialog("Kaihen Closet", "Hierarchy でアバターを選んでください。\nSelect your avatar in the Hierarchy.", "OK");
        return go;
    }

    [MenuItem("GameObject/Kaihen Closet/シェイプキーをコピー (Copy Shape Keys)", false, 20)]
    [MenuItem("Tools/Kaihen Closet/シェイプキーをコピー (Copy Shape Keys)")]
    static void Copy()
    {
        var go = Target();
        if (go == null) return;
        var data = new Data();
        int count = 0;
        foreach (var smr in go.GetComponentsInChildren<SkinnedMeshRenderer>(true))
        {
            var mesh = smr.sharedMesh;
            if (mesh == null) continue;
            var mk = new MeshKeys { mesh = smr.name };
            for (int i = 0; i < mesh.blendShapeCount; i++)
            {
                float w = smr.GetBlendShapeWeight(i);
                if (Mathf.Abs(w) < 0.0001f) continue; // 0 のものは保存しない
                mk.keys.Add(new Key { name = mesh.GetBlendShapeName(i), value = (float)Math.Round(w, 2) });
            }
            if (mk.keys.Count > 0) { data.meshes.Add(mk); count += mk.keys.Count; }
        }
        EditorGUIUtility.systemCopyBuffer = JsonUtility.ToJson(data);
        EditorUtility.DisplayDialog("Kaihen Closet",
            $"{count} 個のシェイプキーをコピーしました。\n改変クローゼットの「クリップボードから取り込む」で保存できます。\n\nCopied {count} shape keys.", "OK");
    }

    [MenuItem("GameObject/Kaihen Closet/シェイプキーを貼り付け (Paste Shape Keys)", false, 21)]
    [MenuItem("Tools/Kaihen Closet/シェイプキーを貼り付け (Paste Shape Keys)")]
    static void Paste()
    {
        var go = Target();
        if (go == null) return;
        Data data = null;
        try { data = JsonUtility.FromJson<Data>(EditorGUIUtility.systemCopyBuffer); } catch { }
        if (data == null || data.kaihenCloset != "shapekeys" || data.meshes == null)
        {
            EditorUtility.DisplayDialog("Kaihen Closet", "クリップボードにシェイプキーがありません。\n改変クローゼットで「Unity用にコピー」を押してください。\n\nNo shape keys in the clipboard.", "OK");
            return;
        }
        var smrs = go.GetComponentsInChildren<SkinnedMeshRenderer>(true);
        bool reset = EditorUtility.DisplayDialog("Kaihen Closet",
            "保存されていないシェイプキーを 0 に戻しますか？\n（「はい」で保存したときと同じ見た目になります）\n\nReset shape keys that are not in the data to 0?", "はい / Yes", "いいえ / No");
        foreach (var smr in smrs) Undo.RecordObject(smr, "Paste Shape Keys");
        if (reset)
        {
            foreach (var smr in smrs)
            {
                if (smr.sharedMesh == null) continue;
                for (int i = 0; i < smr.sharedMesh.blendShapeCount; i++) smr.SetBlendShapeWeight(i, 0f);
            }
        }
        int applied = 0;
        var missing = new List<string>();
        foreach (var mk in data.meshes)
        {
            var targets = string.IsNullOrEmpty(mk.mesh) ? smrs : smrs.Where(s => s.name == mk.mesh).ToArray();
            if (targets.Length == 0) targets = smrs; // メッシュ名が違う場合は全メッシュから探す
            foreach (var k in mk.keys)
            {
                bool found = false;
                foreach (var smr in targets)
                {
                    var mesh = smr.sharedMesh;
                    if (mesh == null) continue;
                    int idx = mesh.GetBlendShapeIndex(k.name);
                    if (idx < 0) continue;
                    smr.SetBlendShapeWeight(idx, k.value);
                    found = true;
                }
                if (found) applied++; else missing.Add(k.name);
            }
        }
        string msg = $"{applied} 個のシェイプキーを反映しました。\nApplied {applied} shape keys.";
        if (missing.Count > 0) msg += $"\n\n見つからなかったもの / Not found ({missing.Count}):\n" + string.Join(", ", missing.Take(20)) + (missing.Count > 20 ? " …" : "");
        EditorUtility.DisplayDialog("Kaihen Closet", msg, "OK");
    }
    // ---- 改変アバターを unitypackage で保存 ----
    // シーン上のアバターを Prefab にして、使っているモデル・マテリアル・テクスチャなどを一緒に書き出す。
    // VCC で入れるツール（Packages フォルダ）やスクリプトは含めない（読み込み先で入れ直す）。
    [MenuItem("GameObject/Kaihen Closet/改変アバターをunitypackageで保存 (Export Avatar)", false, 22)]
    [MenuItem("Tools/Kaihen Closet/改変アバターをunitypackageで保存 (Export Avatar)")]
    static void ExportAvatar()
    {
        var go = Target();
        if (go == null) return;
        string safeName = string.Join("_", go.name.Split(System.IO.Path.GetInvalidFileNameChars()));
        string prefabPath;
        if (PrefabUtility.IsPartOfPrefabAsset(go))
        {
            prefabPath = AssetDatabase.GetAssetPath(go);
        }
        else
        {
            if (!AssetDatabase.IsValidFolder("Assets/KaihenCloset")) AssetDatabase.CreateFolder("Assets", "KaihenCloset");
            prefabPath = AssetDatabase.GenerateUniqueAssetPath($"Assets/KaihenCloset/{safeName}.prefab");
            bool ok;
            PrefabUtility.SaveAsPrefabAsset(go, prefabPath, out ok);
            if (!ok)
            {
                EditorUtility.DisplayDialog("Kaihen Closet", "Prefab の作成に失敗しました。\nFailed to create a prefab.", "OK");
                return;
            }
        }
        var deps = AssetDatabase.GetDependencies(prefabPath, true)
            .Where(p => p.StartsWith("Assets/") && !p.EndsWith(".cs") && !p.EndsWith(".dll"))
            .Distinct().ToArray();
        string file = EditorUtility.SaveFilePanel("unitypackage の保存先 / Save unitypackage", "", safeName + ".unitypackage", "unitypackage");
        if (string.IsNullOrEmpty(file)) return;
        EditorUtility.DisplayProgressBar("Kaihen Closet", "unitypackage を書き出し中… / Exporting…", 0.5f);
        try { AssetDatabase.ExportPackage(deps, file, ExportPackageOptions.Default); }
        finally { EditorUtility.ClearProgressBar(); }
        long bytes = new System.IO.FileInfo(file).Length;
        EditorUtility.RevealInFinder(file);
        EditorUtility.DisplayDialog("Kaihen Closet",
            $"保存しました（{deps.Length} ファイル・{bytes / 1024f / 1024f:0.0} MB）。\n" +
            "このファイルを改変クローゼットのアバター画面にドラッグ&ドロップすると登録できます。\n\n" +
            "※ VCC で入れるツール（lilToon・Modular Avatar など）は含まれません。読み込むプロジェクトに先に入れてください。\n\n" +
            $"Saved ({deps.Length} files). Tools installed via VCC are not included.", "OK");
    }
}
#endif
