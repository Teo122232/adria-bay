using UnityEngine;

/// <summary>
/// Creates the first ADRIA BAY greybox at runtime.
/// This is intentionally a blockout: proportions and spatial relationships first,
/// detailed Meshy assets and final materials later.
/// </summary>
public class AdriaBayBootstrap : MonoBehaviour
{
    [Header("World scale (metres)")]
    [SerializeField] private float seaSize = 2400f;
    [SerializeField] private float mainIslandRadiusX = 520f;
    [SerializeField] private float mainIslandRadiusZ = 330f;

    private Material seaMaterial;
    private Material landMaterial;
    private Material roadMaterial;

    private void Start()
    {
        seaMaterial = MakeMaterial(new Color(0.035f, 0.30f, 0.38f));
        landMaterial = MakeMaterial(new Color(0.72f, 0.66f, 0.48f));
        roadMaterial = MakeMaterial(new Color(0.18f, 0.19f, 0.18f));

        CreateSea();
        CreateIsland("Mainland - coastal city", Vector3.zero, mainIslandRadiusX, mainIslandRadiusZ, 12f);
        CreateIsland("Island - west", new Vector3(-650f, -2f, 180f), 150f, 95f, 7f);
        CreateIsland("Island - south", new Vector3(430f, -2f, -520f), 110f, 75f, 5f);
        CreateIsland("Island - east", new Vector3(720f, -2f, 230f), 190f, 105f, 8f);
        CreateRoad("Coastal road - blockout", new Vector3(-360f, 13f, -80f), new Vector3(360f, 13f, -80f), 12f);
        CreateRoad("City avenue - blockout", new Vector3(30f, 13f, -250f), new Vector3(30f, 13f, 240f), 16f);

        SetupLighting();
        CreateCamera();
    }

    private Material MakeMaterial(Color color)
    {
        Shader shader = Shader.Find("Standard");
        Material material = new Material(shader);
        material.color = color;
        return material;
    }

    private void CreateSea()
    {
        GameObject sea = GameObject.CreatePrimitive(PrimitiveType.Plane);
        sea.name = "Sea";
        sea.transform.position = new Vector3(0f, 0f, 0f);
        sea.transform.localScale = new Vector3(seaSize / 10f, 1f, seaSize / 10f);
        sea.GetComponent<Renderer>().sharedMaterial = seaMaterial;
    }

    private void CreateIsland(string islandName, Vector3 center, float radiusX, float radiusZ, float height)
    {
        const int segments = 96;
        const int rings = 10;
        Vector3[] vertices = new Vector3[1 + segments * rings];
        int[] triangles = new int[segments * (rings - 1) * 6 + segments * 3];

        vertices[0] = new Vector3(0f, height, 0f);
        for (int ring = 1; ring <= rings; ring++)
        {
            float t = (float)ring / rings;
            for (int i = 0; i < segments; i++)
            {
                float angle = i * Mathf.PI * 2f / segments;
                float variation = 1f + 0.055f * Mathf.Sin(angle * 5f) + 0.035f * Mathf.Cos(angle * 9f);
                float x = Mathf.Cos(angle) * radiusX * t * variation;
                float z = Mathf.Sin(angle) * radiusZ * t * variation;
                float y = height * (1f - t) + 1.5f * Mathf.Sin(angle * 3f) * t;
                vertices[1 + (ring - 1) * segments + i] = new Vector3(x, y, z);
            }
        }

        int index = 0;
        for (int i = 0; i < segments; i++)
        {
            int a = 1 + i;
            int b = 1 + (i + 1) % segments;
            triangles[index++] = 0; triangles[index++] = a; triangles[index++] = b;
        }
        for (int ring = 1; ring < rings; ring++)
        {
            int inner = 1 + (ring - 1) * segments;
            int outer = 1 + ring * segments;
            for (int i = 0; i < segments; i++)
            {
                int next = (i + 1) % segments;
                int a = inner + i, b = inner + next, c = outer + i, d = outer + next;
                triangles[index++] = a; triangles[index++] = c; triangles[index++] = b;
                triangles[index++] = b; triangles[index++] = c; triangles[index++] = d;
            }
        }

        Mesh mesh = new Mesh();
        mesh.name = islandName + " mesh";
        mesh.vertices = vertices;
        mesh.triangles = triangles;
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();

        GameObject island = new GameObject(islandName);
        island.transform.position = center;
        MeshFilter filter = island.AddComponent<MeshFilter>();
        filter.sharedMesh = mesh;
        MeshRenderer renderer = island.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = landMaterial;
        island.AddComponent<MeshCollider>().sharedMesh = mesh;
    }

    private void CreateRoad(string roadName, Vector3 start, Vector3 end, float width)
    {
        Vector3 direction = end - start;
        GameObject road = GameObject.CreatePrimitive(PrimitiveType.Cube);
        road.name = roadName;
        road.transform.position = (start + end) * 0.5f;
        road.transform.rotation = Quaternion.LookRotation(direction.normalized, Vector3.up);
        road.transform.localScale = new Vector3(width, 0.5f, direction.magnitude);
        road.GetComponent<Renderer>().sharedMaterial = roadMaterial;
    }

    private void SetupLighting()
    {
        RenderSettings.ambientLight = new Color(0.58f, 0.62f, 0.66f);
        GameObject sun = new GameObject("Mediterranean Sun");
        Light light = sun.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1.25f;
        sun.transform.rotation = Quaternion.Euler(38f, -32f, 0f);
    }

    private void CreateCamera()
    {
        if (Camera.main != null) return;
        GameObject cameraObject = new GameObject("Main Camera");
        cameraObject.tag = "MainCamera";
        Camera camera = cameraObject.AddComponent<Camera>();
        camera.fieldOfView = 55f;
        cameraObject.transform.position = new Vector3(0f, 620f, -780f);
        cameraObject.transform.rotation = Quaternion.Euler(38f, 0f, 0f);
    }
}
